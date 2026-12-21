extends Node2D

const CAST_DIRECTION := Vector2(0.78, 0.20)
var silhouettes: Array[PackedVector2Array] = []
var contacts: Array[PackedVector2Array] = []

func add_house(footprint: PackedVector2Array, projected_height: float, ridge_horizontal: bool) -> void:
	var left := footprint[0]
	var front := footprint[1]
	var right := footprint[2]
	var back := footprint[3]
	var ground_depth := front.y - back.y
	var roof_height := maxf(8.0, projected_height - ground_depth * 0.65)
	var wall_shadow := CAST_DIRECTION * roof_height * 0.65
	var ridge_shadow := CAST_DIRECTION * roof_height
	var ridge_a := (left + back) * 0.5 if ridge_horizontal else (left + front) * 0.5
	var ridge_b := (front + right) * 0.5 if ridge_horizontal else (back + right) * 0.5
	var points := footprint.duplicate()
	for corner in footprint:
		points.append(corner + wall_shadow)
	points.append(ridge_a + ridge_shadow)
	points.append(ridge_b + ridge_shadow)
	var hull := Geometry2D.convex_hull(points)
	if hull.size() > 3 and hull[0].is_equal_approx(hull[hull.size() - 1]):
		hull.resize(hull.size() - 1)
	if hull.size() >= 3:
		silhouettes.append(hull)
		contacts.append(footprint)
	queue_redraw()

var prop_material: ShaderMaterial

func add_prop(sprite: Sprite2D) -> void:
	if prop_material == null:
		prop_material = ShaderMaterial.new()
		prop_material.shader = preload("res://prop_shadow.gdshader")
	var shadow := Sprite2D.new()
	shadow.texture = sprite.texture
	shadow.region_enabled = true
	shadow.region_rect = sprite.region_rect
	shadow.centered = false
	shadow.offset = sprite.offset
	shadow.material = prop_material
	shadow.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR
	var scale_x := sprite.scale.x
	var scale_y := sprite.scale.y
	shadow.transform = Transform2D(Vector2(0.26, -0.66) * scale_x,
		-CAST_DIRECTION * 0.62 * scale_y, sprite.position)
	add_child(shadow)
	var radius := sprite.region_rect.size.x * scale_x * 0.24
	var contact := PackedVector2Array()
	for i in range(12):
		var angle := TAU * float(i) / 12.0
		contact.append(sprite.position + Vector2(cos(angle), sin(angle) * 0.48) * radius)
	contacts.append(contact)
	queue_redraw()

func _draw() -> void:
	for hull in silhouettes:
		draw_feathered(hull, 3.0, Color(0.075, 0.09, 0.045, 0.08))
		draw_feathered(hull, 1.5, Color(0.075, 0.09, 0.045, 0.12))
		draw_colored_polygon(hull, Color(0.075, 0.09, 0.045, 0.30))
	for footprint in contacts:
		draw_feathered(footprint, 1.5, Color(0.055, 0.06, 0.035, 0.18))

func draw_feathered(polygon: PackedVector2Array, fringe: float, color: Color) -> void:
	for contour in Geometry2D.offset_polygon(polygon, fringe, Geometry2D.JOIN_ROUND):
		if contour.size() >= 3:
			draw_colored_polygon(contour, color)
