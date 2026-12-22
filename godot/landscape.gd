extends RefCounted

const ASSETS := "res://generated/assets/"
const TERRAIN := preload("res://terrain.gdshader")
const Vehicle := preload("res://vehicle.gd")

func surface(data: Dictionary) -> Sprite2D:
	var cells := Image.create_empty(data.width, data.height, false, Image.FORMAT_RGB8)
	var biomes := Image.create_empty(data.width, data.height, false, Image.FORMAT_RG8)
	for y in range(data.height):
		for x in range(data.width):
			var i: int = y * data.width + x
			var kind := int(data.ground[i])
			if kind == 2:
				biomes.set_pixel(x, y, Color.RED)
				kind = 0 # Grass beneath the independently blended forest floor.
			elif kind == 1 and data.fields[i] < 8:
				biomes.set_pixel(x, y, Color.GREEN)
			cells.set_pixel(x, y, Color8(kind, 255 if data.hills[i] else 0, data.fields[i]))
	var mat := ShaderMaterial.new()
	mat.shader = TERRAIN
	mat.set_shader_parameter("biomes", ImageTexture.create_from_image(biomes))
	var forest := preload("res://generated/assets/forest.jpg").get_image()
	forest.generate_mipmaps()
	mat.set_shader_parameter("forest", ImageTexture.create_from_image(forest))
	var blades: Texture2D = load(ASSETS + "meadow_carpet.jpg")
	var grass_image := blades.get_image()
	grass_image.generate_mipmaps()
	mat.set_shader_parameter("grass_detail", ImageTexture.create_from_image(grass_image))
	for kind in ["grass", "grass_worn", "field", "water", "road", "planks", "rubble", "sand"]:
		mat.set_shader_parameter(kind, load(ASSETS + kind + ".jpg"))
	mat.set_shader_parameter("tile", data.tile)
	var river: Variant = data.get("river")
	mat.set_shader_parameter("has_river", river != null)
	if river != null:
		var centers: Array = river.centers
		var axis := Image.create_empty(1, centers.size(), false, Image.FORMAT_RG8)
		for y in centers.size():
			var center: float = centers[y]
			var whole := floori(center)
			axis.set_pixel(0, y, Color8(whole, roundi((center - whole) * 255.0), 0))
		mat.set_shader_parameter("river_axis", ImageTexture.create_from_image(axis))
	var size := Vector2i(data.width, data.height) * int(data.roads.resolution)
	var packed := Marshalls.base64_to_raw(data.roads.distances)
	var bytes := packed.decompress(size.x * size.y * 2, FileAccess.COMPRESSION_DEFLATE)
	var roads := Image.create_from_data(size.x, size.y, false, Image.FORMAT_RG8, bytes)
	mat.set_shader_parameter("distances", ImageTexture.create_from_image(roads))
	var ground := Sprite2D.new()
	ground.texture = ImageTexture.create_from_image(cells)
	ground.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	ground.texture_repeat = CanvasItem.TEXTURE_REPEAT_DISABLED
	ground.centered = false
	ground.material = mat
	ground.transform = Transform2D(Vector2(1, 0.5) * data.tile, Vector2(-1, 0.5) * data.tile, Vector2.ZERO)
	ground.z_index = -1
	return ground

func plant(layer: Node2D, vegetation: Array) -> void:
	var trees := preload("res://generated/assets/woodland_trees.webp")
	var shrubs := preload("res://generated/assets/forest_undergrowth.webp")
	var reeds := preload("res://generated/assets/river_reeds.webp")
	for item in vegetation:
		var plant := Sprite2D.new()
		var frame: int = item[3]
		var size: Vector2
		var width: float
		var anchor := 1.0
		var columns := 3
		if frame < 4:
			plant.texture = trees
			columns = 2
			size = Vector2(192, 256)
			width = (54.0 if frame < 2 else 67.0) * 0.75
			plant.position.y = 2.0
		elif frame < 10:
			plant.texture = shrubs
			frame -= 4
			size = Vector2(256, 192)
			width = 43.0 if item[4] else 25.0
			anchor = 0.54 if item[4] else 0.86
		else:
			plant.texture = reeds
			frame -= 10
			size = Vector2(192, 160)
			width = 16.0
		plant.region_enabled = true
		plant.region_rect = Rect2(Vector2(frame % columns, floorf(float(frame) / columns)) * size, size)
		plant.centered = false
		plant.offset = -size * Vector2(0.5, anchor)
		plant.scale = Vector2.ONE * (width * item[2] / size.x)
		plant.position += Vehicle.project(Vector2(item[0], item[1]))
		layer.add_child(plant)
