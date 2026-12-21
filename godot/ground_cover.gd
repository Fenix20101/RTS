extends Node2D

const ATLAS_SHADER := preload("res://cover.gdshader")
const FLOATS_PER_PLANT := 16
var grass: MultiMeshInstance2D

func setup(cover: Dictionary) -> void:
	var atlas: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://generated/plants.json"))
	var blades := Image.new()
	if blades.load_svg_from_string(atlas.grass) != OK:
		push_error("Cannot rasterize grass atlas")
		return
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
	grass = add_batch(cover.tufts, ImageTexture.create_from_image(blades))

func add_shadow_atlas(data: Variant, filename: String) -> void:
	if not data is Dictionary or data.count == 0:
		return
	var texture: Texture2D = load("res://generated/assets/" + filename)
	var pixels := texture.get_image()
	pixels.generate_mipmaps()
	add_batch(data, ImageTexture.create_from_image(pixels), true)

func add_batch(data: Dictionary, atlas: Texture2D, silhouette := false) -> MultiMeshInstance2D:
	var layer := MultiMeshInstance2D.new()
	add_child(layer)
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
	var mat := ShaderMaterial.new()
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
		grass.visible = get_canvas_transform().x.length() > 0.9
