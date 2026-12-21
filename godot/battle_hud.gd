extends Control

const Vehicle = preload("res://vehicle.gd")
const Menu = preload("res://menu.gd")
const GOLD := Color("d9b45a")
const INK := Color("e4e0cc")
var battle
var source: Dictionary
var objectives: Array
var flags: Array
var font := SystemFont.new()
var bold := SystemFont.new()
var mono := SystemFont.new()
var group_style: StyleBoxTexture
var portrait_style: StyleBoxTexture
var info_style: StyleBoxTexture
var strip := Panel.new()
var top := Panel.new()
var info := preload("res://unit_info.gd").new()
var mini := preload("res://minimap.gd").new()
var timer: Label
var title: Label
var actions := {}
var top_buttons: Array[Button] = []
var goals := PanelContainer.new()
var tasks := VBoxContainer.new()
var messages := VBoxContainer.new()
var inspect
class Shelter extends Node2D:
	var card: Dictionary
	var world_position: Vector2
	var bounds: Rect2
	var hp: float
	var friendly := true
	var passengers: Array = []
var shelters: Array = []
var building
var selection: Array = []
var mode := ""
var attack_cursor: ImageTexture
var repair_cursor: ImageTexture
var reload_cursors: Array[ImageTexture] = []
var reload_cursor_frame := -1

func setup_attack_cursor() -> void:
	var image := Image.new()
	var shape := '<circle cx="20" cy="20" r="13"/><path d="M20 2V12 M20 28V38 M2 20H12 M28 20H38 M19 20H21"/>'
	var svg := '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" fill="none" stroke-linecap="round">'
	svg += '<g stroke="#260707" stroke-width="4">' + shape + '</g>'
	svg += '<g stroke="#ff3636" stroke-width="2">' + shape + '</g></svg>'
	if image.load_svg_from_string(svg) == OK:
		attack_cursor = ImageTexture.create_from_image(image)
		Input.set_custom_mouse_cursor(attack_cursor, Input.CURSOR_CAN_DROP, Vector2(20,20))

func cursor_texture(content: String) -> ImageTexture:
	var image := Image.new()
	var svg := '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40">' + content + '</svg>'
	if image.load_svg_from_string(svg) != OK:
		return null
	return ImageTexture.create_from_image(image)

func setup_service_cursors() -> void:
	repair_cursor = cursor_texture('<path d="M7 34L19 22C15 14 21 5 29 5L25 12L29 16L36 12C37 21 30 26 23 25L12 37Q8 38 7 34Z" fill="#d2d7d0" stroke="#26291f" stroke-width="2.5" stroke-linejoin="round"/><circle cx="11" cy="33" r="2" fill="#555e54"/>')
	if repair_cursor:
		Input.set_custom_mouse_cursor(repair_cursor, Input.CURSOR_DRAG, Vector2(20,20))
	for i in 4:
		var y := 2 + i * 5
		var magazine := '<path d="M11 20H29L27 35Q20 38 11 34Z" fill="#646e5a" stroke="#151a14" stroke-width="2"/><path d="M15 24H25M15 28H24M15 32H23" stroke="#b3b99e" stroke-width="1.6"/>'
		var round_icon := '<g transform="translate(0,%d)"><path d="M17 0Q20 -3 23 0V12H17Z" fill="#e0b961" stroke="#29271e" stroke-width="1.6"/><path d="M17 9H23" stroke="#f4da91" stroke-width="1.4"/></g>' % y
		var texture := cursor_texture(magazine + round_icon)
		if texture:
			reload_cursors.append(texture)
	if not reload_cursors.is_empty():
		Input.set_custom_mouse_cursor(reload_cursors[0], Input.CURSOR_HELP, Vector2(20,20))

func service_cursor(target: Vehicle, clock: float) -> Input.CursorShape:
	if not target or not target.visible or target.hp <= 0 or not target.friendly or target.card.truck:
		return Input.CURSOR_ARROW
	var repair := false
	var reload := false
	for unit: Vehicle in selection:
		if unit == target or unit.card.type != "truck" or not unit.controllable() or unit.supply <= 0:
			continue
		repair = repair or (not target.infantry and target.hp < target.stats.hp and unit.supply >= 2)
		for i in target.stats.weapons.size():
			var weapon: Dictionary = target.stats.weapons[i]
			if weapon.get("left") == null or weapon.left >= target.card.ammo[i]:
				continue
			var cost := 1 if weapon.type == "bullet" or i == target.card.mainIndex else 3
			reload = reload or unit.supply >= cost
	if repair and reload:
		return Input.CURSOR_DRAG if fmod(clock, 2.4) < 1.2 else Input.CURSOR_HELP
	if repair: return Input.CURSOR_DRAG
	if reload: return Input.CURSOR_HELP
	return Input.CURSOR_ARROW

func cursor_at(point: Vector2) -> Input.CursorShape:
	if not battle.dragging and not panning:
		var hovered: Vehicle = battle.unit_at(point)
		if hovered and not hovered.friendly and hovered.hp > 0:
			return Input.CURSOR_CAN_DROP
		if hovered and mode.is_empty():
			var service := service_cursor(hovered, Time.get_ticks_msec() / 1000.0)
			if service != Input.CURSOR_ARROW: return service
	return Input.CURSOR_CROSS if mode else Input.CURSOR_ARROW

func _exit_tree() -> void:
	Input.set_default_cursor_shape(Input.CURSOR_ARROW)
	Input.set_custom_mouse_cursor(null, Input.CURSOR_CAN_DROP)
	Input.set_custom_mouse_cursor(null, Input.CURSOR_DRAG)
	Input.set_custom_mouse_cursor(null, Input.CURSOR_HELP)

var last_group := 0
var last_time := 0
var last_event: Vector2
var remaining := 0.0
var popup
var hold := [0.0,0.0]
var finished := false
var previous_tasks := ""
var panning := false
var wave := 0
var wave_at := -1.0

func gradient(a: String,b: String,radial := false) -> StyleBoxTexture:
	var texture := GradientTexture2D.new()
	texture.gradient = Gradient.new()
	texture.gradient.colors = PackedColorArray([Color(a),Color(b)])
	texture.fill_to = Vector2(0,1)
	if radial:
		texture.fill = GradientTexture2D.FILL_RADIAL
		texture.fill_from = Vector2(0.5,0.6)
	var style := StyleBoxTexture.new()
	style.texture = texture
	return style

func box(bg: String,edge: String) -> StyleBoxFlat:
	var style := StyleBoxFlat.new()
	style.bg_color = Color(bg)
	style.border_color = Color(edge)
	style.set_border_width_all(1)
	return style

func label(parent: Control, value: String, pixels: int, color: Color, face: Font) -> Label:
	var item := Label.new()
	item.text = value
	item.add_theme_font_override("font",face)
	item.add_theme_font_size_override("font_size",pixels)
	item.add_theme_color_override("font_color",color)
	item.mouse_filter = MOUSE_FILTER_IGNORE
	parent.add_child(item)
	return item

func setup(game, data: Dictionary, catalog: Dictionary) -> void:
	battle = game
	for house in data.buildings:
		if not house.has("capacity"): continue
		var shelter := Shelter.new()
		shelter.card = house
		shelter.hp = house.hp
		shelter.bounds = Rect2(house.x,house.y,house.w,house.h)
		shelter.world_position = shelter.bounds.get_center()*battle.tile
		shelter.position = Vehicle.project(shelter.world_position)
		shelters.append(shelter)
		battle.add_child(shelter)
	setup_attack_cursor()
	setup_service_cursors()
	source = catalog
	flags = data.flags
	if game.active_id == "campaign-ussr": wave_at = 18.0
	objectives = data.objectives
	last_event = battle.camera.position
	process_mode = PROCESS_MODE_ALWAYS
	mouse_filter = MOUSE_FILTER_IGNORE
	set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	font.font_names = PackedStringArray(["Segoe UI","Arial"])
	bold.font_names = font.font_names
	bold.font_weight = 700
	mono.font_names = PackedStringArray(["Consolas","Courier New"])
	group_style = gradient("4a4c3a","33352a")
	portrait_style = gradient("4b5236","23261a",true)
	info_style = gradient("17180f","1f2116")
	add_child(top)
	top.add_theme_stylebox_override("panel",gradient("1d2117","1d2117d9"))
	title = label(top,battle.title,14,Color("e8dcb0"),bold)
	title.clip_text = true
	timer = label(top,"00:00",14,GOLD,mono)
	for entry in [["×1","Скорость игры (+)",cycle_speed],["⏸","Пауза (P / Esc)",open_dialog.bind("pause")],["🔊","Звук (M)",sound],["?","Справка (F1)",open_dialog.bind("help")]]:
		var btn := Button.new()
		btn.text = entry[0]
		btn.tooltip_text = entry[1]
		btn.focus_mode = FOCUS_NONE
		btn.mouse_default_cursor_shape = CURSOR_POINTING_HAND
		btn.pressed.connect(entry[2])
		btn.add_theme_font_override("font",font)
		btn.add_theme_font_size_override("font_size",14)
		btn.add_theme_color_override("font_color",INK)
		btn.add_theme_stylebox_override("normal",box("3b4129","5b6343"))
		btn.add_theme_stylebox_override("hover",box("4c5434","d9b45a"))
		top.add_child(btn)
		top_buttons.append(btn)
	add_child(goals)
	var frame := box("1c2018eb","5b6343")
	frame.content_margin_top = 8
	frame.content_margin_bottom = 8
	frame.content_margin_left = 12
	frame.content_margin_right = 12
	goals.add_theme_stylebox_override("panel",frame)
	goals.custom_minimum_size.x = 220
	goals.add_child(tasks)
	tasks.add_theme_constant_override("separation",1)
	goals.resized.connect(layout)
	add_child(messages)
	messages.position = Vector2(10,46)
	messages.mouse_filter = MOUSE_FILTER_IGNORE
	messages.add_theme_constant_override("separation",3)
	add_child(strip)
	strip.add_theme_stylebox_override("panel",gradient("4a4c3c","26281f"))
	strip.draw.connect(draw_metal)
	strip.add_child(mini)
	mini.setup(game,data,source.palette)
	strip.add_child(info)
	info.hud = self
	info.clip_contents = true
	var normal := gradient("5a5c48","3c3e30")
	var hover := gradient("6b6c52","4a4b38")
	var active := gradient("3a3c2e","4c4e3c")
	for cmd in source.commands:
		var button := Button.new()
		button.name = cmd.id
		button.focus_mode = FOCUS_NONE
		button.tooltip_text = cmd.tip
		button.mouse_default_cursor_shape = CURSOR_POINTING_HAND
		button.add_theme_stylebox_override("normal",normal)
		button.add_theme_stylebox_override("disabled",normal)
		button.add_theme_stylebox_override("hover",hover)
		button.add_theme_stylebox_override("pressed",active)
		button.add_theme_stylebox_override("hover_pressed",active)
		button.pressed.connect(command.bind(cmd.id))
		button.draw.connect(draw_command.bind(button,cmd))
		strip.add_child(button)
		actions[cmd.id] = button
	resized.connect(layout)
	layout()
	refresh()
	var config = source.missions[battle.active_id]
	message("Игра загружена." if not get_tree().get_meta("resume_game",{}).is_empty() else config.get("start","Командование: захватите переправу у Вербовки. Удачи!"))

func layout() -> void:
	if actions.is_empty(): return
	top.size = Vector2(size.x,38)
	var x := size.x-12
	for i in range(3,-1,-1):
		var btn := top_buttons[i]
		btn.size = Vector2([52,37,40,29][i],28)
		x -= btn.size.x
		btn.position = Vector2(x,5)
		x -= 12
	title.position = Vector2(12,9)
	title.size.x = minf(bold.get_string_size(title.text,HORIZONTAL_ALIGNMENT_LEFT,-1,14).x+2,maxf(0,x-82))
	timer.position = Vector2(title.size.x+24,10)
	goals.visible = size.x>800
	goals.position = Vector2(size.x-goals.size.x-10,46)
	var narrow := size.x <= 800
	strip.size = Vector2(size.x,211 if narrow else 168)
	strip.position = Vector2(0,size.y-strip.size.y)
	mini.position = Vector2(14,14)
	mini.size = Vector2(160,80) if narrow else Vector2(240,120)
	info.position = Vector2(mini.size.x+24,14)
	info.size = Vector2(maxf(10,size.x-info.position.x-(14 if narrow else 254)),89 if narrow else 144)
	var cols := 4 if narrow else 2
	var w := floorf((size.x-43)/4) if narrow else 112.0
	var i := 0
	for btn in actions.values():
		btn.position = Vector2((14 if narrow else size.x-244)+(i%cols)*(w+5),(110 if narrow else 14)+floori(float(i)/cols)*(32 if narrow else 30))
		btn.size = Vector2(w*2+5 if narrow and i==8 else w,27 if narrow else 25)
		i += 1
	strip.queue_redraw()
	info.queue_redraw()

func draw_metal() -> void:
	var w := strip.size.x
	var h := strip.size.y
	strip.draw_line(Vector2.ZERO,Vector2(w,0),Color("6d6f58"),3)
	strip.draw_line(Vector2(0,2),Vector2(w,2),Color("ffffff33"))
	for i in range(0,int(w),5):
		strip.draw_rect(Rect2(i,3,2,h-3),Color("ffffff05"))
		strip.draw_rect(Rect2(i+2,3,3,h-3),Color("00000006"))
	for cx in [8,w-8]:
		strip.draw_circle(Vector2(cx,9),4,Color("1a1b14"))
		strip.draw_circle(Vector2(cx,8),3,Color("666750"))
		strip.draw_circle(Vector2(cx-1,7),1.5,Color("b9b79c"))
	strip.draw_rect(mini.get_rect().grow(4),Color("17180f"))
	strip.draw_rect(mini.get_rect().grow(3),Color("3a3c2f"))
	strip.draw_rect(info.get_rect().grow(1),Color("12130c"))
	strip.draw_style_box(info_style,info.get_rect())

func draw_command(btn: Button,cmd: Dictionary) -> void:
	var active := is_active(cmd.id)
	var area := Rect2(Vector2.ZERO,btn.size)
	if active: btn.draw_rect(area,Color("3a3c2e"))
	btn.draw_rect(area,Color("8a7a3a") if active or btn.is_hovered() else Color("1c1d15"),false,1)
	btn.draw_line(Vector2(1,1),Vector2(btn.size.x-1,1),Color("ffffe640"))
	btn.draw_line(Vector2(1,btn.size.y-2),btn.size-Vector2(1,2),Color("00000055"),2)
	var caption: String = cmd.label.to_upper()
	var px := 11
	while px>8 and font.get_string_size(caption,HORIZONTAL_ALIGNMENT_LEFT,-1,px).x+15>btn.size.x:
		px -= 1
	var offset := Vector2(round((btn.size.x-font.get_string_size(caption,HORIZONTAL_ALIGNMENT_LEFT,-1,px).x-11)/2),round(btn.size.y/2)+4)
	btn.draw_string(mono,offset,cmd.key,HORIZONTAL_ALIGNMENT_LEFT,-1,11,GOLD)
	btn.draw_string(font,offset+Vector2(11,0),caption,HORIZONTAL_ALIGNMENT_LEFT,-1,px,Color("ece6c8"))

func stamp() -> String:
	return "%02d:%02d" % [floori(battle.elapsed/60.0),int(battle.elapsed)%60]

func message(value: String,edge := "8aa0b8") -> void:
	if messages.get_child_count() >= 7:
		var oldest := messages.get_child(0)
		messages.remove_child(oldest)
		oldest.queue_free()
	var item := label(messages,stamp()+"   "+value,13,INK,font)
	var style := box("141810d1",edge)
	style.set_border_width_all(0)
	style.border_width_left = 3
	style.content_margin_left = 12
	style.content_margin_right = 10
	style.content_margin_top = 4
	style.content_margin_bottom = 4
	item.add_theme_stylebox_override("normal",style)
	if item.get_minimum_size().x > minf(520,size.x*0.52):
		item.custom_minimum_size.x = minf(520,size.x*0.52)
		item.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	var tween := item.create_tween()
	tween.tween_interval(9)
	tween.tween_property(item,"modulate:a",0,1)
	tween.tween_callback(item.queue_free)

func refresh() -> void:
	selection = battle.vehicles.filter(func(u): return u.selected and u.controllable())
	if not selection.is_empty():
		inspect = null
		building = null
	if selection.is_empty(): mode = ""

	info.refresh(selection,inspect)
	mini.queue_redraw()
	timer.text = stamp()
	top_buttons[0].text = "×"+str(float(battle.game_speed)).trim_suffix(".0")
	top_buttons[2].text = "🔇" if AudioServer.is_bus_mute(0) else "🔊"
	var summary := str(objectives)
	if previous_tasks != summary:
		previous_tasks = summary
		for child in tasks.get_children():
			tasks.remove_child(child)
			child.queue_free()
		label(tasks,"З А Д А Ч И",11,GOLD,font)
		for obj in objectives:
			var done: bool = obj.get("done",false)
			var line := label(tasks,("☑ " if done else "☐ ")+obj.text,13,Color("8fd27a") if done else INK,font)
			if done:
				line.draw.connect(func(): line.draw_line(Vector2(0,9),Vector2(line.size.x,9),Color("8fd27a")))
		goals.set_deferred("size",Vector2.ZERO)
	for id in actions:
		var button: Button = actions[id]
		var enabled := not selection.is_empty()
		match id:
			"fire": enabled = selection.any(func(u): return u.card.main)
			"face": enabled = selection.any(func(u): return not u.infantry)
			"dig","prone","stand": enabled = selection.any(func(u): return u.infantry)
			"exit": enabled = (building != null and not building.passengers.is_empty()) or selection.any(func(u): return not u.passengers.is_empty())
		button.disabled = not enabled
		button.modulate.a = 1.0 if enabled else 0.4
		button.queue_redraw()

func is_active(id: String) -> bool:
	if id == "hold": return not selection.is_empty() and selection.all(func(u): return u.hold_fire)
	if id in ["prone","stand"]:
		var infantry := selection.filter(func(u): return u.infantry)
		return not infantry.is_empty() and infantry.all(func(u): return u.stance == id)
	return id == mode

func cycle_speed() -> void:
	var speeds := [1.0,1.5,2.0,0.5]
	battle.game_speed = speeds[(speeds.find(battle.game_speed)+1)%4]
	refresh()

func sound() -> void:
	AudioServer.set_bus_mute(0,not AudioServer.is_bus_mute(0))
	refresh()

func open_dialog(page: String) -> void:
	if is_instance_valid(popup): return
	Input.set_default_cursor_shape(Input.CURSOR_ARROW)
	battle.dragging = false
	battle.queue_redraw()
	panning = false
	get_tree().paused = true
	popup = Menu.new()
	popup.battle = battle
	popup.page = page
	get_parent().add_child(popup)

func draw_garrison(shelter: Shelter, view: Transform2D, zoom: float) -> void:
	if shelter.hp <= 0 or shelter.passengers.is_empty(): return
	var house := shelter.card
	var wall := 19.0
	if house.get("kind") in ["pillbox","log_bunker"]: wall = 10.0
	elif house.get("style") == "tall_izba": wall = 32.0
	elif house.get("style") == "barrack": wall = 16.0
	var corner := Vector2(shelter.bounds.position.x,shelter.bounds.end.y)
	var left := view * Vehicle.project(corner * float(battle.tile))
	var pos := (left - Vector2(17,wall*zoom+4)).round()
	var count := 0
	for soldier in shelter.passengers:
		if not soldier.friendly or soldier.hp <= 0: continue
		var fraction := clampf(soldier.hp / soldier.stats.hp,0,1)
		draw_rect(Rect2(pos,Vector2(15,4)),Color("261f19"))
		draw_rect(Rect2(pos+Vector2.ONE,Vector2(maxf(1,roundf(13*fraction)),2)),
			Color("8fd354") if fraction>0.35 else Color("dc694e"))
		pos.y += 5
		count += 1
	if count > 0:
		var roof := (view*shelter.position - Vector2(13,38*zoom)).round()
		draw_rect(Rect2(roof,Vector2(26,4)),Color("261f19"))
		draw_rect(Rect2(roof+Vector2.ONE,Vector2(24*shelter.hp/house.hp,2)),Color("b7cc8e"))

func infantry_count(unit: Vehicle) -> int:
	if not unit.friendly or unit.stats.kind != "veh": return 0
	var count := 0
	for passenger in unit.passengers:
		if passenger.infantry and passenger.hp > 0: count += 1
	return count

func _draw() -> void:
	# Keep the outline pixel-aligned above terrain, foliage and unit sprites.
	var show_all := Input.is_physical_key_pressed(KEY_ALT)
	var view: Transform2D = battle.get_canvas_transform()
	var zoom := view.x.length()
	for shelter in shelters:
		draw_garrison(shelter,view,zoom)
	for unit: Vehicle in battle.vehicles:
		if not unit.visible or unit.hp <= 0: continue
		var riders := infantry_count(unit)
		if not (unit.selected or show_all or unit.hp < unit.stats.hp or riders > 0): continue
		var anchor := view * unit.position
		var lift := maxf(13, (20 if unit.infantry else 30) * zoom)
		if riders > 0: lift = maxf(lift,12*zoom+15+7*(ceili(riders/6.0)-1))
		var width := roundf(clampf(22 * zoom, 14, 36))
		var pos := (anchor - Vector2(width / 2, lift)).round()
		var track := Rect2(pos, Vector2(width, 3))
		if unit.selected:
			draw_rect(track.grow(3), Color("090b07"))
			draw_rect(track.grow(2), Color("e8dcb0"))
		draw_rect(track.grow(1), Color("090b07"))
		draw_rect(track, Color("49493e"))
		track.size.x = clampf(roundf(width * unit.hp / unit.stats.hp), 1, width)
		draw_rect(track, Color("97d975") if unit.friendly else Color("ef7758"))
		for i in riders:
			var row := floori(i/6.0)
			var columns := mini(6,riders-row*6)
			var center := Vector2(anchor.x+(i%6-(columns-1)*0.5)*7,pos.y+10+row*7).round()
			draw_circle(center,3.3,Color("090b07"),true,-1,true)
			draw_circle(center,2.3,Color("8fd354"),true,-1,true)

func _process(delta: float) -> void:
	if get_tree().paused: return
	queue_redraw()
	var cursor := Input.CURSOR_ARROW
	if get_viewport().gui_get_hovered_control() == null:
		cursor = cursor_at(get_viewport().get_mouse_position())
	if cursor == Input.CURSOR_HELP and not reload_cursors.is_empty():
		var frame := int(Time.get_ticks_msec() / 110.0) % reload_cursors.size()
		if frame != reload_cursor_frame:
			reload_cursor_frame = frame
			Input.set_custom_mouse_cursor(reload_cursors[frame], Input.CURSOR_HELP, Vector2(20,20))
	Input.set_default_cursor_shape(cursor)
	remaining -= delta
	if remaining <= 0:
		remaining = 0.2
		refresh()
	if battle.dragging and not Input.is_mouse_button_pressed(MOUSE_BUTTON_LEFT):
		battle.dragging = false
		battle.queue_redraw()

func camera_step(delta: float) -> void:
	var move := Input.get_vector("ui_left","ui_right","ui_up","ui_down")
	var point := get_local_mouse_position()
	if get_window().has_focus() and Rect2(Vector2.ZERO,size).has_point(point) and not panning and not battle.dragging:
		if point.x <= 6: move.x -= 1
		if point.x >= size.x-6: move.x += 1
		if point.y <= 6: move.y -= 1
		if point.y >= size.y-6: move.y += 1
	if move != Vector2.ZERO or panning:
		var center: Vector2 = battle.camera.position+move*900.0*delta/battle.camera.zoom.x
		var point_world := Vector2(center.y+center.x/2,center.y-center.x/2)
		battle.camera.position = Vehicle.project(point_world.clamp(Vector2.ZERO,mini.extent*battle.tile))

func _input(event: InputEvent) -> void:
	if get_tree().paused: return
	if event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_MIDDLE:
		panning = event.pressed
	if event is InputEventMouseMotion and panning:
		battle.camera.position -= event.relative/battle.camera.zoom
		return
	if not event is InputEventKey or not event.pressed or event.echo: return
	var key: int = event.physical_keycode if event.physical_keycode else event.keycode
	match key:
		KEY_ESCAPE:
			if mode: mode = ""; refresh()
			else: open_dialog("pause")
		KEY_P,KEY_PAUSE: open_dialog("pause")
		KEY_F5: open_dialog("save")
		KEY_F1: open_dialog("help")
		KEY_F11:
			var win := get_window()
			win.mode = Window.MODE_WINDOWED if win.mode == Window.MODE_FULLSCREEN else Window.MODE_FULLSCREEN
		KEY_EQUAL,KEY_KP_ADD,KEY_PLUS: cycle_speed()
		KEY_M: sound()
		KEY_SPACE: battle.camera.position = last_event
		_:
			if key == KEY_A and event.ctrl_pressed:
				for unit in battle.vehicles:
					unit.selected = unit.controllable()
				refresh()
				if not selection.is_empty(): battle.audio.reply(selection[0])
			elif key >= KEY_1 and key <= KEY_9:
				group(key-KEY_0,event)
			else:
				for cmd in source.commands:
					if key == cmd.key.unicode_at(0) and not event.ctrl_pressed:
						command(cmd.id)
	get_viewport().set_input_as_handled()

func group(n: int,event: InputEventKey) -> void:
	if event.ctrl_pressed or event.alt_pressed:
		for u in battle.vehicles:
			if u.squad == n: u.squad = 0
		for u in selection: u.squad = n
		message("Группа %d назначена" % n)
	else:
		var members: Array = battle.vehicles.filter(func(u): return u.squad == n and u.controllable())
		if members.is_empty(): return
		var now := Time.get_ticks_msec()
		if last_group == n and now-last_time < 400:
			var center := Vector2.ZERO
			for member in members: center += member.position
			battle.camera.position = center/members.size()
		last_group = n
		last_time = now
		for u in battle.vehicles:
			u.selected = members.has(u) or (event.shift_pressed and u.selected)
		refresh()
		battle.audio.reply(members[0])

func stop(u) -> void:
	u.route.clear()
	u.route_index = 0
	u.face_order = INF
	u.dig_time = 0
	u.attack_move = false
	u.target_unit = null
	u.focus_unit = null
	u.ground_order = Vector2.INF
	u.boarding = null
	u.service_target = null
	u.service_timer = 0.0
	u.service_repath = 0.0
	for i in range(battle.orders.size()-1,-1,-1):
		if battle.orders[i].vehicle == u: battle.orders.remove_at(i)

func command(id: String) -> void:
	refresh()
	if actions[id].disabled: return
	if id == "exit" and building: unload(building)
	var enable := not is_active(id)
	mode = id if id in ["amove","fire","face"] else ""
	var speaker: Vehicle
	for u in selection:
		match id:
			"stop":
				stop(u)
				if not speaker: speaker = u
			"hold":
				u.hold_fire = enable
				if not speaker: speaker = u
			"prone","stand":
				if u.infantry:
					u.stance = id if enable else ""
					u.queue_redraw()
					if not speaker: speaker = u
			"dig":
				if u.infantry and not u.dug and u.dig_time <= 0:
					stop(u)
					u.dig_time = 12.0
					if not speaker: speaker = u
			"exit":
				if not u.passengers.is_empty() and not speaker: speaker = u
				unload(u)
	battle.audio.reply(speaker, "ack")
	if id == "hold": message("Приказ: не открывать огонь" if enable else "Приказ: огонь по готовности")
	if id in ["prone","stand"]: message(("Пехота: лечь, передвигаться ползком" if id == "prone" else "Пехота: встать") if enable else "Пехота: действовать по обстановке")
	refresh()

func point_order(world: Vector2,repeat: bool) -> void:
	match mode:
		"amove":
			battle.order_move(world)
			for unit in selection: unit.attack_move = true
		"face":
			var speaker: Vehicle
			for unit in selection:
				if not unit.infantry:
					if not speaker: speaker = unit
					stop(unit)
					if unit.stats.kind == "veh":
						unit.drive_speed = 0
						unit.face_order = (world-unit.world_position).angle()
					else:
						unit.facing = (world-unit.world_position).angle()
						unit.turret_angle = unit.facing
					unit.queue_redraw()
			battle.feedback.mark(world)
			battle.audio.reply(speaker, "ack")
		"fire":
			var speaker: Vehicle
			for unit in selection:
				if unit.card.main:
					var index := int(unit.card.mainIndex)
					if index < 0 or index >= unit.stats.weapons.size() or unit.world_position.distance_to(world)>unit.stats.weapons[index].range*battle.tile:
						continue
					stop(unit)
					unit.ground_order = world
					if not speaker: speaker = unit
			if speaker:
				battle.feedback.mark(world)
				battle.audio.reply(speaker, "attack")
			else: message("Выбранные юниты не могут вести огонь по площади","e5b43a")
	if not repeat: mode = ""
	refresh()

func right_click(world: Vector2, target = null, ctrl := false) -> void:
	if mode:
		mode = ""
		refresh()
		return
	if ctrl and not actions.fire.disabled:
		mode = "fire"
		point_order(world,false)
		return
	if target and target.friendly and target.card.capacity > 0 and selection.any(func(u): return u.infantry):
		var speaker: Vehicle
		var seats: int = target.card.capacity - target.passengers.size()
		for other in battle.vehicles:
			if other.boarding == target and other.hp > 0:
				seats -= 1
		for u in selection:
			if seats <= 0: break
			if u.infantry and u.boarding != target:
				seats -= 1
				if not speaker: speaker = u
				stop(u)
				u.boarding = target
				battle.orders.append({"vehicle":u,"cell":entry_cell(target,u)})
		battle.audio.reply(speaker, "ack")
		return
	if target is Vehicle and target.friendly:
		var speaker: Vehicle
		for unit in selection:
			if unit == target: continue
			if provider_for(unit,target) != null:
				stop(unit)
				unit.service_target = target
				if not speaker: speaker = unit
		if speaker:
			battle.audio.reply(speaker,"ack")
			battle.feedback.mark(target.world_position)
			refresh()
			return
	battle.order_move(world, "attack" if target and not target.friendly else "move")
	if target and not target.friendly:
		for u in selection:
			u.focus_unit = target
			u.attack_move = true
	refresh()

func provider_for(unit: Vehicle,target: Vehicle) -> Vehicle:
	if unit.card.type == "truck" and not target.card.truck: return unit
	if unit.card.get("medic",false) and target.infantry and target.hp<target.stats.hp: return unit
	if unit.infantry and (target.card.type=="truck" or target.card.get("medic",false)): return target
	return null

func service_step(unit: Vehicle,dt: float) -> void:
	var target: Vehicle = unit.service_target
	var provider := provider_for(unit,target)
	if not provider or not target.visible or target.hp<=0 or not unit.controllable() or provider.supply<=0:
		stop(unit)
		return
	var recipient := target if provider == unit else unit
	if unit.world_position.distance_to(target.world_position)>unit.stats.radius+target.stats.radius+8:
		unit.service_repath -= dt
		if unit.service_repath<=0:
			unit.service_repath = 0.75
			if unit.route_index>=unit.route.size() or unit.route[-1].distance_to(target.world_position)>battle.tile:
				battle.orders.append({"vehicle":unit,"cell":Vector2i(target.world_position/battle.tile)})
		return
	unit.route.clear()
	unit.service_timer -= dt
	if unit.service_timer>0: return
	unit.service_timer = 1.0
	var before := provider.supply
	if provider.card.medic:
		var heal := mini(10,mini(provider.supply,ceili(recipient.stats.hp-recipient.hp)))
		recipient.hp = minf(recipient.stats.hp,recipient.hp+heal)
		provider.supply -= heal
	else:
		for i in recipient.stats.weapons.size():
			var weapon: Dictionary = recipient.stats.weapons[i]
			if weapon.get("left")==null: continue
			var bullet: bool = weapon.type=="bullet"
			var main: bool = i==recipient.card.mainIndex
			var cost := 1 if bullet or main else 3
			var per_pack := 20 if bullet else 1
			var capacity := int(recipient.card.ammo[i])
			var packs := mini(ceili((capacity-weapon.left)/float(per_pack)),mini(4 if main and not bullet else 1,floori(float(provider.supply)/cost)))
			weapon.left = mini(capacity,weapon.left+packs*per_pack)
			provider.supply -= cost*packs
		if not recipient.infantry and recipient.hp<recipient.stats.hp and provider.supply>=2:
			recipient.hp = minf(recipient.stats.hp,recipient.hp+10)
			provider.supply -= 2
	if before==provider.supply: stop(unit)
	recipient.queue_redraw()

func unload(u) -> void:
	var gun: bool = u is Vehicle and u.stats.kind == "gun"
	if gun:
		stop(u)
		u.selected = false
		u.setup_remaining = 0.0
	for passenger in u.passengers:
		passenger.carrier = null
		passenger.world_position = (Vector2(entry_cell(u,passenger))+Vector2.ONE/2)*battle.tile
		if gun:
			var center := Vector2i((u.world_position * 2 / battle.tile).round())
			var directions := [Vector2i.LEFT, Vector2i.RIGHT, Vector2i.DOWN, Vector2i.UP]
			var grid: AStarGrid2D = battle.fences.grid
			for i in directions.size():
				var step: Vector2i = directions[(i + u.passengers.find(passenger)) % directions.size()]
				var dest := center + step * 2
				if grid.region.has_point(dest) and not grid.is_point_solid(center + step) and not grid.is_point_solid(dest):
					passenger.world_position = Vector2(dest) * battle.tile / 2.0
					break
		passenger.position = Vehicle.project(passenger.world_position)
		passenger.show()
	u.passengers.clear()

func update_passenger(u) -> void:
	if u.carrier:
		if u.carrier.hp <= 0: unload(u.carrier)
		return
	if u.boarding:
		var transport = u.boarding
		if u.hp <= 0 or transport.hp <= 0 or transport.passengers.size() >= transport.card.capacity:
			stop(u)
			return
		var gun: bool = transport is Vehicle and transport.stats.kind == "gun"
		var reach: float = battle.tile * (3.5 if transport is Shelter else 2.0)
		if gun:
			reach = u.stats.radius + transport.stats.radius + 9
			if u.route_index >= u.route.size() and u.world_position.distance_to(transport.world_position) > reach:
				if battle.orders.any(func(order): return order.vehicle == u): return
				if u.route.is_empty() or transport.route_index >= transport.route.size():
					stop(u)
					return
			if not u.route.is_empty() and u.route[-1].distance_to(transport.world_position) > battle.tile and transport.route_index < transport.route.size():
				stop(u)
				u.boarding = transport
				battle.orders.append({"vehicle":u, "cell":entry_cell(transport,u)})
				return
		if u.world_position.distance_to(transport.world_position) <= reach:
			if gun:
				var start := Vector2i((u.world_position * 2 / battle.tile).round())
				var end := Vector2i((transport.world_position * 2 / battle.tile).round())
				var path: Array = battle.fences.grid.get_id_path(start, end)
				if path.is_empty() or path.size() > 3:
					if u.route_index >= u.route.size() and not battle.orders.any(func(order): return order.vehicle == u):
						stop(u)
					return
				if transport.passengers.is_empty(): transport.setup_remaining = transport.card.setup
			stop(u)
			u.selected = false
			u.carrier = transport
			transport.passengers.append(u)
			u.hide()
			refresh()

func house_at(screen: Vector2):
	for height in range(0,33,8):
		var pos: Vector2 = battle.screen_to_world(screen+Vector2(0,height*battle.camera.zoom.x))/battle.tile
		for shelter in shelters:
			if shelter.bounds.has_point(pos) and battle.fog.mask.get_pixelv(Vector2i(pos)).a8 < 138:
				return shelter
	return null

func entry_cell(target,unit) -> Vector2i:
	var center := Vector2i(target.world_position/battle.tile)
	if not target is Shelter: return center
	var nearest := INF
	var result := center
	for y in range(-3,4):
		for x in range(-3,4):
			var cell := center+Vector2i(x,y)
			if not battle.grid.region.has_point(cell) or battle.grid.is_point_solid(cell): continue
			var distance: float = (Vector2(cell)+Vector2.ONE/2).distance_to(unit.world_position/battle.tile)
			var score: float = distance+Vector2(cell-center).length()*2
			if score < nearest:
				nearest = score
				result = cell
	return result

func finish(win: bool) -> void:
	finished = true
	refresh()
	open_dialog("win" if win else "lose")

func update_mission(dt: float) -> void:
	if finished or battle.benchmark: return
	if battle.active_id == "training":
		if not objectives[0].get("done",false) and battle.vehicles.any(func(u): return u.passive and u.hp <= 0):
			objectives[0].done = true
			message("Мишень уничтожена.","6fd35a")
		return
	var alive := [0,0]
	var held := [0,0]
	var units := []
	for u in battle.vehicles:
		if not u.active() or u.card.truck or (u.reserve < 0 and u.spawn_at > battle.elapsed): continue
		alive[0 if u.friendly else 1] += 1
		if u.spawn_at > battle.elapsed: continue
		units.append(u)
		if battle.active_id == "demo" and u.friendly and u.infantry and not objectives[0].get("done",false):
			var cell := Vector2i(u.world_position/battle.tile)
			if absi(cell.x-23)<7 and absi(cell.y-71)<5 and battle.fog.hills[cell.x+cell.y*battle.fog.bounds.size.x]:
				objectives[0].done = true
				message("Высота занята.","6fd35a")
				last_event = u.position
	for f in flags:
		var point := Vector2(f.x+0.5,f.y+0.5)*float(battle.tile)
		var count := [0,0]
		for u in units:
			if u.world_position.distance_to(point) <= f.r*battle.tile:
				count[0 if u.friendly else 1] += 1
		f.contested = count[0]>0 and count[1]>0
		if not f.contested and count[0]+count[1]>0:
			var side := 0 if count[0]>0 else 1
			var signum := 1 if side == 0 else -1
			f.v = clampf(f.v+signum*(10+minf(count[side],6)*3)*dt,-100,100)
			var owner := "player" if side == 0 else "enemy"
			if f.v*signum >= 100 and f.owner != owner:
				f.owner = owner
				last_event = Vehicle.project(point)
				message("Захвачена точка «%s»." % f.name if side == 0 else "Противник отбил точку %s!" % f.id,"6fd35a" if side == 0 else "e0503c")
			elif f.v*signum > 0 and f.owner != owner:
				f.owner = null
		if f.owner and not f.contested: held[0 if f.owner=="player" else 1] += 1
		for obj in objectives:
			if obj.get("id","") == f.id: obj.done = f.owner=="player" and not f.contested
	if alive[0] == 0:
		finish(false)
	elif battle.active_id == "tank-battle":
		for side in 2:
			hold[side] = minf(15,hold[side]+dt) if held[side]>=2 else 0.0
		objectives[0].done = hold[0]>=15
		objectives[0].text = "Удержать две точки 15 секунд" if hold[0]==0 else ("Две точки удержаны" if hold[0]>=15 else "Удерживайте две точки. Осталось %d с" % ceili(15-hold[0]))
		if alive[1]==0 or hold[0]>=15: finish(true)
		elif hold[1]>=15: finish(false)
	elif battle.active_id == "demo":
		crossing_events()
		if objectives[-1].get("done",false): finish(true)
	elif battle.active_id == "campaign-ussr" or source.missions[battle.active_id].has("reserve"):
		check_waves(held)
	elif held[0] == flags.size() and not flags.is_empty(): finish(true)


# Crossing groups use negative IDs to keep them distinct from campaign waves.
const CROSSING := [
	["A",6,Vector2i(1,74),Vector2i(20,74),["medium","medium","rifle","rifle","rifle","rifle","truck"],"С запада прибыли два средних танка, стрелки и грузовик снабжения."],
	["B",8,Vector2i(1,81),Vector2i(20,81),["heavy","medium","howitzer","howitzer","truck","rifle","rifle","rifle","at"],"С запада прибыли тяжёлый и средний танки, две гаубицы, пехота и грузовик."],
	["A",45,Vector2i(126,54),Vector2i(49,70),["rifle","rifle","rifle","rifle","smg","mg","light"],"Противник контратакует переправу с востока!"],
	["B",35,Vector2i(126,54),Vector2i(78,50),["medium","medium","rifle","rifle","rifle","rifle","smg","smg","at"],"Противник перебрасывает танки к деревне!"],
	["B",40,Vector2i(126,84),Vector2i(80,56),["rifle","rifle","rifle","mg"],""]
]

func crossing_events() -> void:
	for f in flags:
		if f.id == "C": continue
		if not f.has("captured_at"):
			if f.owner != "player": continue
			f.captured_at = battle.elapsed
			message("Подкрепление прибудет через %d с." % (6 if f.id=="A" else 8),"6fd35a")
		for n in CROSSING.size():
			var group: Array = CROSSING[n]
			if group[0]!=f.id or battle.elapsed < f.captured_at + group[1]: continue
			var key := "sent_%d" % n
			if f.get(key,false): continue
			f[key] = true
			var arriving = battle.deferred_units.filter(func(u): return u.reserve == -1-n)
			var guns := []
			var slot := 0
			for unit in arriving:
				unit.spawn_at = 0
				battle.deferred_units.erase(unit)
				if unit.friendly and unit.stats.kind=="gun": guns.append(unit)
				if unit.friendly and unit.card.type=="rifle" and not guns.is_empty():
					unit.carrier = guns.pop_front()
					unit.carrier.passengers.append(unit)
					guns.append(unit.carrier)
					continue
				if unit.friendly: unit.show()
				var goal: Vector2i = group[3] + Vector2i(slot%3, floori(slot/3.0))*2
				battle.orders.append({"vehicle":unit,"cell":goal})
				slot += 1
			if n < 2:
				last_event = Vehicle.project((Vector2(group[2])+Vector2.ONE*2.5)*battle.tile)
				battle.audio.effect("radio",battle.camera.get_screen_center_position())
			if group[5] != "": message(group[5],"6fd35a" if n < 2 else "e5b43a")

func add_reserves(data: Dictionary,catalog: Dictionary,pair: String) -> void:
	if data.id == "demo":
		var factions := pair.split("_")
		for n in CROSSING.size():
			var group: Array = CROSSING[n]
			var friendly := n < 2
			var faction := factions[0 if friendly else 1]
			for i in group[4].size():
				var kind: String = group[4][i]
				var key := faction + "_" + kind
				if not catalog.cards.has(key): key = faction + "_inf_" + kind
				var c: Dictionary = catalog.cards[key]
				var cell: Vector2i = group[2] + Vector2i(i%3, floori(i/3.0))*2
				data.units.append({"reserve":-1-n,"sprite":key,"x":(cell.x+0.5)*data.tile,"y":(cell.y+0.5)*data.tile,
					"angle":0 if friendly else PI,"combat":c.combat.duplicate(true),"speed":c.speed,
					"vision":c.vision,"friendly":friendly,"infantry":c.combat.kind=="inf","spawnAt":INF})
		return
	var config: Dictionary = catalog.missions[data.id]
	if not config.has("waves") and not config.has("reserve"): return
	var groups := []
	for count in config.get("waves",[]):
		var types := []
		types.resize(int(count))
		types.fill("light")
		types.append_array(["rifle", "rifle", "rifle", "mg", "at", "smg"])
		groups.append(types)
	if config.has("reserve"):
		groups.append(config.reserve + ["rifle", "rifle", "mg", "at", "smg"])
	for n in groups.size():
		for i in groups[n].size():
			var kind: String = groups[n][i]
			var key: String = config.enemy+"_"+kind
			if not catalog.cards.has(key): key = config.enemy+"_inf_"+kind
			var c: Dictionary = catalog.cards[key]
			var x: float = round(data.width*6/7) if config.has("waves") else (10 if config.east else data.width-11)
			x += floori(i / 5.0) * (3 if not config.east else -3)
			var y: float = data.flags[0].y+(i%5)*3-6
			data.units.append({"reserve":n+1,"sprite":key,"x":(x+0.5)*data.tile,"y":(y+0.5)*data.tile,
				"angle":0 if config.east else PI,"combat":c.combat.duplicate(true),"speed":c.speed,
				"vision":c.vision,"friendly":false,"infantry":c.combat.kind=="inf","spawnAt":1e9})

func check_waves(held: Array) -> void:
	var defense: bool = battle.active_id == "campaign-ussr"
	if held[1] and (defense or wave_at>=0 or wave>0):
		finish(false)
		return
	if not defense and held[0] and wave_at<0 and wave==0:
		wave_at = battle.elapsed+12
		message("Контратака начнётся через 12 секунд. Удержите позицию.","e5b43a")
	if wave_at>=0:
		if battle.elapsed<wave_at: return
		wave_at = -1
		wave += 1
		var flag = flags[0]
		last_event = Vehicle.project(Vector2(flag.x,flag.y)*battle.tile)
		for unit in battle.vehicles:
			if unit.reserve != wave: continue
			unit.spawn_at = 0
			battle.deferred_units.erase(unit)
			battle.orders.append({"vehicle":unit,"cell":Vector2i(flag.x,flag.y)})
		message("Волна %d из %d. Танки и пехота идут с востока." % [wave,objectives.size()] if defense else "Противник начал контратаку.","e5b43a")
	elif wave>0 and not battle.vehicles.any(func(u): return u.reserve==wave and u.hp>0):
		objectives[wave-1 if defense else -1].done = true
		if defense and wave<objectives.size():
			wave_at = battle.elapsed+15
			message("Первая волна отбита. Вторая начнётся через 15 секунд.","6fd35a")
		elif defense or held[0]==flags.size(): finish(true)



