extends Node2D

const ATLAS_SHADER := preload("res://cover.gdshader")
const FLOATS_PER_PLANT := 16
var grass: Node2D
var grass_material: ShaderMaterial
var clearance: Image
var clearance_texture: ImageTexture
var clearance_step: float
var clearance_timer := 0.0

func setup(cover: Dictionary, sorted_layer: Node2D, map_size: Vector2i, tile_size: float) -> void:
	var blades := preload("res://generated/assets/meadow_grass.png").get_image()
	var bushes := preload("res://generated/assets/trees.png")
	var foliage := bushes.get_image()
	foliage.generate_mipmaps()
	blades.fix_alpha_edges()
	blades.generate_mipmaps()
	add_batch(cover.shadows, null)
	add_shadow_atlas(cover.get("treeShadows"), "woodland_trees.webp")
	add_shadow_atlas(cover.get("shrubShadows"), "forest_undergrowth.webp")
	add_shadow_atlas(cover.get("reedShadows"), "river_reeds.webp")
	add_batch(cover.bushes, ImageTexture.create_from_image(foliage))
	grass = Node2D.new()
	grass.y_sort_enabled = true
	sorted_layer.add_child(grass)
	grass_material = ShaderMaterial.new()
	grass_material.shader = ATLAS_SHADER
	grass_material.set_shader_parameter("meadow", true)
	clearance_step = tile_size / 4.0
	clearance = Image.create_empty(map_size.x * 4, map_size.y * 4, false, Image.FORMAT_R8)
	clearance_texture = ImageTexture.create_from_image(clearance)
	grass_material.set_shader_parameter("unit_clearance", clearance_texture)
	grass_material.set_shader_parameter("map_world_size", Vector2(map_size) * tile_size)
	var meadow_texture := ImageTexture.create_from_image(blades)
	for band in cover.grassBands:
		var strip := add_batch(band, meadow_texture, false, grass, grass_material)
		strip.position.y = band.y

# Fade only the foreground grass around visible units. Keep the meadow continuous at their feet.
func refresh_clearance(units: Array, delta: float) -> void:
	clearance_timer -= delta
	if clearance_timer > 0.0:
		return
	clearance_timer = 0.10
	clearance.fill(Color.BLACK)
	var bounds := Rect2i(Vector2i.ZERO, clearance.get_size())
	for kind in ["inf", "veh", "gun"]:
		for unit in units:
			if not unit.visible or unit.hp <= 0 or unit.carrier != null or unit.stats.kind != kind:
				continue
			var radius: float = float(unit.stats.radius) + (9.0 if kind == "gun" else 3.0)
			var center := Vector2i(((unit.world_position - Vector2.ONE * 3.0) / clearance_step).floor())
			var extent := Vector2i.ONE * ceili(radius / clearance_step)
			var stamp := Rect2i(center - extent, extent * 2 + Vector2i.ONE).intersection(bounds)
			if stamp.has_area():
				var strength := 0.28 if kind == "inf" else (0.78 if kind == "gun" else 0.50)
				clearance.fill_rect(stamp, Color(strength, 0, 0))
	clearance_texture.update(clearance)

func add_shadow_atlas(data: Variant, filename: String) -> void:
	if not data is Dictionary or data.count == 0:
		return
	var texture: Texture2D = load("res://generated/assets/" + filename)
	var pixels := texture.get_image()
	pixels.generate_mipmaps()
	add_batch(data, ImageTexture.create_from_image(pixels), true)

func add_batch(data: Dictionary, atlas: Texture2D, silhouette := false, parent: Node2D = null, shared_material: ShaderMaterial = null) -> MultiMeshInstance2D:
	var layer := MultiMeshInstance2D.new()
	(parent if parent != null else self).add_child(layer)
	if data.count == 0:
		return layer
	var batch := MultiMesh.new()
	batch.transform_format = MultiMesh.TRANSFORM_2D
	batch.mesh = QuadMesh.new()
	batch.use_colors = true
	batch.use_custom_data = true
	batch.instance_count = data.count
	var packed := Marshalls.base64_to_raw(data.buffer)
	var size := batch.instance_count * FLOATS_PER_PLANT * 4
	batch.buffer = packed.decompress(size, FileAccess.COMPRESSION_DEFLATE).to_float32_array()
	var mat := shared_material
	if mat == null:
		mat = ShaderMaterial.new()
		mat.shader = ATLAS_SHADER
		mat.set_shader_parameter("shadow", atlas == null or silhouette)
		mat.set_shader_parameter("silhouette", silhouette)
	layer.material = mat
	layer.texture_filter = TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	layer.texture = atlas
	layer.multimesh = batch
	return layer

func _process(_delta: float) -> void:
	if grass:
		var zoom := get_canvas_transform().x.length()
		grass.visible = zoom > 0.40
		grass_material.set_shader_parameter("meadow_opacity", smoothstep(0.40, 0.90, zoom))
