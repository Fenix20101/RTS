extends Control

const Vehicle = preload("res://vehicle.gd")
var battle
var terrain: ImageTexture
var flags: Array
var extent: Vector2
var remaining := 0.0

func setup(game, data: Dictionary, palette: Array) -> void:
	battle = game
	extent = Vector2(data.width, data.height)
	flags = data.flags
	var image := Image.create_empty(data.width, data.height, false, Image.FORMAT_RGB8)
	for i in data.terrain.size():
		var rgb: Array = palette[data.terrain[i]]
		var lift := 28 if data.hills[i] else 0
		image.set_pixel(i % int(data.width), floori(i/data.width), Color8(rgb[0]+lift,rgb[1]+lift,rgb[2]+lift))
	terrain = ImageTexture.create_from_image(image)
	clip_contents = true
	texture_filter = TEXTURE_FILTER_NEAREST
	mouse_default_cursor_shape = CURSOR_POINTING_HAND

func _process(delta: float) -> void:
	remaining -= delta
	if remaining <= 0:
		remaining = 0.15
		queue_redraw()

func projection() -> Transform2D:
	var k := minf(size.x-8,(size.y-8)*2)/(extent.x+extent.y)
	var origin := size/2 - Vehicle.project(extent/2)*k
	return Transform2D(Vector2(k,k/2),Vector2(-k,k/2),origin)

func _gui_input(event: InputEvent) -> void:
	var right: bool = event is InputEventMouseButton and event.pressed and event.button_index == MOUSE_BUTTON_RIGHT
	var drag: bool = event is InputEventMouseMotion and event.button_mask & MOUSE_BUTTON_MASK_LEFT
	if not right and not drag and not (event is InputEventMouseButton and event.pressed and event.button_index == MOUSE_BUTTON_LEFT):
		return
	var world: Vector2 = (projection().affine_inverse()*event.position).clamp(Vector2.ZERO,extent)*battle.tile
	if right:
		battle.hud.right_click(world)
	else:
		battle.camera.position = Vehicle.project(world)
	queue_redraw()
	accept_event()

func _draw() -> void:
	var bounds := Rect2(Vector2.ZERO,size)
	draw_rect(bounds.grow(4),Color("1a1b14"))
	draw_rect(bounds.grow(3),Color("3a3c2f"))
	draw_rect(bounds,Color("0b0e0b"))
	var matrix := projection()
	draw_set_transform_matrix(matrix)
	draw_texture(terrain,Vector2.ZERO)
	draw_texture(battle.fog.texture,Vector2.ZERO)
	draw_rect(Rect2(Vector2.ZERO,extent),Color("a0aa7873"),false,-1)
	draw_set_transform_matrix(Transform2D.IDENTITY)
	for v in battle.vehicles:
		if not v.visible:
			continue
		var point: Vector2 = matrix*(v.world_position/battle.tile)
		var dot := Vector2.ONE*(2 if v.infantry else 3)
		draw_rect(Rect2(point-dot/2,dot),Color.WHITE if v.selected else (Color("7dff5a") if v.friendly else Color("ff4a3a")))
	var corners := PackedVector2Array()
	var viewport := get_viewport_rect().size
	for p in [Vector2.ZERO,Vector2(viewport.x,0),viewport,Vector2(0,viewport.y),Vector2.ZERO]:
		corners.append(matrix*(battle.screen_to_world(p)/battle.tile))
	for i in 4:
		draw_line(corners[i],corners[i+1],Color.WHITE,1.0)
	for f in flags:
		var p := matrix * Vector2(f.x+0.5,f.y+0.5)
		var tint := Color("5fd35f") if f.owner == "player" else (Color("e05a4a") if f.owner == "enemy" else Color("dddddd"))
		var font := ThemeDB.fallback_font
		var text_size := font.get_string_size(f.id,HORIZONTAL_ALIGNMENT_LEFT,-1,14)
		var baseline := (p + Vector2(-text_size.x, font.get_ascent(14)-font.get_descent(14))*0.5).round()
		draw_string_outline(font,baseline,f.id,HORIZONTAL_ALIGNMENT_LEFT,-1,14,3,Color.BLACK)
		draw_string(font,baseline,f.id,HORIZONTAL_ALIGNMENT_LEFT,-1,14,tint)
