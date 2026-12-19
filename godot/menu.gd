extends Control

const BATTLE := "res://battle.tscn"
const Saves = preload("res://menu_saves.gd")
const GOLD := Color("d9b45a")
const INK := Color("e4e0cc")
const MUTED := Color("a7a58f")
const SPEEDS := [0.5, 1.0, 1.5, 2.0]
const SETTINGS := "user://settings.cfg"

var missions := {}
var campaigns := {}
var data: Dictionary
var player := "ussr"
var enemy := "ger"
var page := "root"
var previous := "root"
var panel: PanelContainer
var scroll: ScrollContainer
var column: VBoxContainer
var logo: Label
var settings := ConfigFile.new()
var battle
var fonts := {}
var backdrop: Control
var in_pause := false
var status_text := ""

func _ready() -> void:
	if battle == null:
		for arg in OS.get_cmdline_user_args():
			if arg in ["--self-test", "--benchmark", "--verify-map"] or arg.begins_with("--mission="):
				get_tree().change_scene_to_file.call_deferred(BATTLE)
				return
		var catalog = JSON.parse_string(FileAccess.get_file_as_string("res://generated/missions.json"))
		var menu = JSON.parse_string(FileAccess.get_file_as_string("res://generated/menu.json"))
		if not catalog is Array or not menu is Dictionary:
			push_error("Run node export.cjs to generate menu data.")
			get_tree().quit(1)
			return
		data = menu
		for entry in catalog:
			missions[entry.id] = entry
			if entry.campaign:
				if not campaigns.has(entry.campaign):
					campaigns[entry.campaign] = []
				campaigns[entry.campaign].append(entry.id)
		settings.load(SETTINGS)
		_apply_settings()
		_background()
	else:
		settings.load(SETTINGS)
		in_pause = page == "pause"
		process_mode = Node.PROCESS_MODE_ALWAYS
		set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	resized.connect(_layout)
	_show(page)
	if battle == null and get_tree().has_meta("next_mission"):
		var id = get_tree().get_meta("next_mission")
		get_tree().remove_meta("next_mission")
		page = "campaigns"
		_brief(id)

func _fill(node: Control) -> void:
	add_child(node)
	node.set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	node.mouse_filter = MOUSE_FILTER_IGNORE

func _background() -> void:
	var picture := TextureRect.new()
	picture.texture = load("res://generated/assets/menu-background.webp")
	picture.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	picture.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	_fill(picture)
	var shade := GradientTexture2D.new()
	shade.gradient = Gradient.new()
	shade.gradient.colors = PackedColorArray([Color("0a0e0ab8"), Color("0a0e0a1f")])
	shade.fill_to = Vector2(0.65, 0)
	var veil := TextureRect.new()
	veil.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	veil.texture = shade
	_fill(veil)

func _style(bg: String, edge: String) -> StyleBoxFlat:
	var box := StyleBoxFlat.new()
	box.bg_color = Color(bg)
	box.border_color = Color(edge)
	box.set_border_width_all(1)
	box.set_corner_radius_all(3)
	return box

func _font(weight: int, spacing: int = 0, serif: bool = false) -> Font:
	var key := Vector3i(weight, spacing, int(serif))
	if not fonts.has(key):
		var face := SystemFont.new()
		face.font_names = PackedStringArray(["Georgia", "Times New Roman"] if serif else ["Segoe UI", "Arial"])
		face.font_weight = weight
		var font := FontVariation.new()
		font.base_font = face
		font.spacing_glyph = spacing
		fonts[key] = font
	return fonts[key]

func _label(value: String, pixels := 14, color := INK, parent: Control = column) -> Label:
	var label := Label.new()
	label.text = value
	label.add_theme_font_override("font", _font(400))
	label.add_theme_font_size_override("font_size", pixels)
	label.add_theme_color_override("font_color", color)
	parent.add_child(label)
	return label

func _heading(value: String) -> void:
	var label := _label(value.to_upper(), 13, GOLD)
	label.add_theme_font_override("font", _font(700, 2))
	label.custom_minimum_size.y = 25
	label.vertical_alignment = VERTICAL_ALIGNMENT_BOTTOM

func _button(value: String, action: Callable, primary := true, parent: Control = column) -> Button:
	var button := Button.new()
	button.text = value
	button.add_theme_font_override("font", _font(700 if primary else 600, int(primary)))
	button.add_theme_font_size_override("font_size", 16)
	button.add_theme_stylebox_override("normal", _style("6b5520","d9b45a") if primary else _style("3b4129","5b6343"))
	for state in ["hover", "pressed", "hover_pressed"]:
		button.add_theme_stylebox_override(state, _style("4c5434","d9b45a"))
	button.add_theme_stylebox_override("disabled", _style("3b4129","5b6343"))
	for state in ["font_color", "font_hover_color", "font_pressed_color"]:
		button.add_theme_color_override(state, INK)
	button.mouse_default_cursor_shape = CURSOR_POINTING_HAND
	button.custom_minimum_size.y = 46
	if parent == column:
		button.size_flags_horizontal = SIZE_SHRINK_CENTER
	else:
		button.size_flags_horizontal = SIZE_EXPAND_FILL
	button.pressed.connect(action)
	parent.add_child(button)
	return button

func _layout() -> void:
	if not is_instance_valid(panel):
		return
	var modal := page in ["settings","load","save","pause","help","win","lose"]
	var centered := modal or page == "brief"
	var inset := 12.0 if size.x <= 600 else clampf(size.x * 0.05, 16, 104)
	var widths := {"root":680,"pause":360,"settings":440,"load":440,"save":440,"win":480,"lose":480}
	var width := minf(widths.get(page,760), size.x - inset * 2)
	var pad := 18 if size.x <= 600 else (22 if modal else 30)
	var box := panel.get_theme_stylebox("panel")
	box.content_margin_left = pad
	box.content_margin_right = pad
	if is_instance_valid(logo):
		var scale_px := 32 if page == "pause" else (28 if centered else 46)
		logo.add_theme_font_size_override("font_size", mini(scale_px, maxi(18, int((width - 2*pad)/12.6))))
	for child in column.get_children():
		if child is Button:
			child.custom_minimum_size.x = minf(300, width - 2*pad - 20)
	var height := minf(size.y - 32, column.get_combined_minimum_size().y + box.get_minimum_size().y)
	panel.size = Vector2(width, height)
	panel.position = Vector2((size.x - width)/2 if centered else inset, (size.y - panel.size.y)/2).round()

func _show(target: String) -> void:
	var keep_root := page == "root" and target in ["settings","load"]
	page = target
	logo = null
	if is_instance_valid(backdrop):
		backdrop.hide()
		backdrop.queue_free()
		backdrop = null
	if is_instance_valid(panel):
		if keep_root:
			backdrop = panel.get_parent()
			for child in column.get_children():
				child.focus_mode = FOCUS_NONE
		else:
			panel.get_parent().queue_free()
			panel.get_parent().hide()
	var layer := Control.new()
	_fill(layer)
	var modal := page in ["settings","load","save","pause","help","win","lose"]
	if page == "brief":
		var gradient := GradientTexture2D.new()
		gradient.gradient = Gradient.new()
		gradient.gradient.colors = PackedColorArray([Color("2b3220"),Color("10130d")])
		gradient.fill = GradientTexture2D.FILL_RADIAL
		gradient.fill_from = Vector2(0.5,0.3)
		gradient.fill_to = Vector2(1.0,0.3)
		var background := TextureRect.new()
		background.texture = gradient
		background.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		layer.add_child(background)
		background.set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	elif modal:
		var shade := ColorRect.new()
		shade.color = Color("0000008c") if page in ["pause","help","win","lose"] else Color("000000b3")
		layer.add_child(shade)
		shade.set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	panel = PanelContainer.new()
	layer.add_child(panel)
	var box := _style("1c2018eb" if modal or page == "brief" else "191d15e8", "d9b45a" if page in ["settings","save","load"] else "5b6343")
	box.shadow_size = 32
	box.shadow_color = Color("00000099")
	box.shadow_offset = Vector2(0,10)
	box.set_corner_radius_all(0)
	box.content_margin_top = 26
	box.content_margin_bottom = 26
	panel.add_theme_stylebox_override("panel", box)
	scroll = ScrollContainer.new()
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	scroll.follow_focus = true
	panel.add_child(scroll)
	column = VBoxContainer.new()
	column.size_flags_horizontal = SIZE_EXPAND_FILL
	column.add_theme_constant_override("separation", 10)
	scroll.add_child(column)
	column.minimum_size_changed.connect(_layout.call_deferred)
	if not modal and page != "brief":
		_title("СТАЛЬНОЙ РУБЕЖ")
		var sub := _label("Тактическая стратегия · Вторая мировая · демо-версия", 14, MUTED)
		sub.add_theme_font_override("font", _font(400,1))
		sub.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		sub.custom_minimum_size.y = 32
	match page:
		"root":
			_button("Новая игра", _show.bind("new"))
			_button("Загрузить игру", _show.bind("load"))
			_button("Настройки", _show.bind("settings"))
			_button("Выход", get_tree().quit)
		"new":
			_button("Кампании", _show.bind("campaigns"))
			_button("Одиночные миссии", _show.bind("singles"))
			_button("Назад", _back, false)
		"campaigns":
			_heading("Кампании")
			for key in campaigns:
				_button(key, _brief.bind(campaigns[key][0]), false)
			_button("Назад", _back, false)
		"singles":
			_singles()
		"settings":
			_settings()
		"pause":
			_title("ПАУЗА")
			logo.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
			_button("Продолжить", _back)
			var row := HBoxContainer.new()
			column.add_child(row)
			_button("Сохранить игру",_show.bind("save"),false,row)
			_button("Настройки",_show.bind("settings"),false,row)
			if status_text: _label(status_text,13,GOLD)
			_button("Выйти в меню",_quit_battle,false)
		"help":
			_heading("Управление")
			var table := GridContainer.new()
			table.columns = 2
			table.add_theme_constant_override("h_separation",15)
			column.add_child(table)
			for pair in battle.hud.source.help:
				_label(pair[0],13,GOLD,table)
				var item := _label(pair[1],13,INK,table)
				item.size_flags_horizontal = SIZE_EXPAND_FILL
				item.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
			_heading("Механика")
			var text := _label(battle.hud.source.mechanics,12,INK)
			text.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
			_button("Понятно",_back)
		"win","lose":
			_results()
		"save", "load":
			_slots()
	if not modal and page != "brief":
		var footer := _label("F11 — полный экран", 12, MUTED)
		footer.add_theme_font_override("font", _font(400,1))
		footer.vertical_alignment = VERTICAL_ALIGNMENT_BOTTOM
		footer.custom_minimum_size.y = 29
	_layout()

func _title(value: String) -> void:
	logo = _label(value, 46, Color("e8dcb0"))
	logo.add_theme_font_override("font", _font(900,3,true))
	logo.add_theme_color_override("font_shadow_color", Color.BLACK)
	logo.add_theme_constant_override("shadow_offset_y", 3)
	logo.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART

func _singles() -> void:
	_heading("Одиночные миссии")
	_button("Переправа", _brief.bind("demo"))
	_button("Полигон", _brief.bind("training"))
	_button("Танковый бой", _brief.bind("tank-battle"))
	for own in [true,false]:
		_heading("Ваша сторона" if own else "Противник")
		var row := HFlowContainer.new()
		row.add_theme_constant_override("h_separation", 10)
		column.add_child(row)
		for faction in data.factions:
			var button := _button(faction.name, _choose.bind(own, faction.id), false, row)
			button.custom_minimum_size.x = 150
			button.icon = load("res://generated/assets/flag_%s.png" % faction.id)
			button.expand_icon = true
			button.add_theme_constant_override("icon_max_width", 30)
			button.add_theme_constant_override("h_separation", 10)
			button.alignment = HORIZONTAL_ALIGNMENT_LEFT
			if faction.id == (player if own else enemy):
				button.add_theme_stylebox_override("normal", _style("5e5020","d9b45a"))
			if not own and faction.id == player:
				button.disabled = true
				button.modulate.a = 0.4
			for state in ["normal","disabled","pressed","hover","hover_pressed"]:
				button.get_theme_stylebox(state).content_margin_left = 12
	_heading("Техника и войска сторон")
	var table := GridContainer.new()
	table.columns = 3
	table.add_theme_constant_override("h_separation", 12)
	column.add_child(table)
	var rows: Array = data.pairs[player+"_"+enemy].roster
	for i in rows.size():
		if rows[i][0] == "undefined":
			continue
		for j in 3:
			var cell := _label(rows[i][j], 13, GOLD if i == 0 else (MUTED if j == 0 else INK), table)
			cell.size_flags_horizontal = SIZE_EXPAND_FILL
			cell.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
			cell.custom_minimum_size.y = 21
	_button("Назад", _back, false)

func _choose(own: bool, faction: String) -> void:
	if own:
		player = faction
		if enemy == player:
			for item in data.factions:
				if item.id != player:
					enemy = item.id
					break
	else:
		enemy = faction
	var offset := scroll.scroll_vertical
	_show("singles")
	await get_tree().process_frame
	scroll.set_deferred("scroll_vertical", offset)

func _brief(id: String) -> void:
	previous = page
	_show("brief")
	_heading("Брифинг")
	var mission: Dictionary = missions[id]
	var title: String = mission.title
	if mission.campaign:
		var sequence: Array = campaigns[mission.campaign]
		title = "%d / %d · %s" % [sequence.find(id)+1, sequence.size(), title]
	_title(title)
	var html: String = data.pairs[player+"_"+enemy].briefing if id == "demo" else mission.briefing
	var body := RichTextLabel.new()
	body.bbcode_enabled = true
	body.fit_content = true
	body.scroll_active = false
	body.add_theme_font_override("normal_font", _font(400))
	body.add_theme_font_override("bold_font", _font(700))
	body.add_theme_font_size_override("normal_font_size", 14)
	body.add_theme_font_size_override("bold_font_size", 14)
	body.add_theme_color_override("default_color", Color("d6d2bd"))
	var lines := PackedStringArray()
	var index := 0
	for part in html.replace("<li>","\n<li>").replace("<p>","\n<p>").split("\n"):
		var line := part.strip_edges().replace("<b>","[b]").replace("</b>","[/b]")
		if line.begins_with("<li>"):
			index += 1
			lines.append("%d. %s" % [index, line.trim_prefix("<li>").trim_suffix("</li>")])
		elif line.begins_with("<p>"):
			lines.append("\n" + line.trim_prefix("<p>").trim_suffix("</p>"))
	body.text = "\n".join(lines).strip_edges()
	column.add_child(body)
	var row := HBoxContainer.new()
	column.add_child(row)
	_button("В бой!", _start.bind(id), true, row)
	_button("Назад", _back, true, row)
	_layout()

func _start(id: String, state := {}) -> void:
	get_tree().set_meta("mission", id)
	get_tree().set_meta("pair", state.get("pair",player+"_"+enemy))
	get_tree().set_meta("resume_game", state)
	get_tree().change_scene_to_file(BATTLE)

func _apply_settings() -> void:
	get_tree().set_meta("game_speed", settings.get_value("game","speed",1.0))
	AudioServer.set_bus_volume_linear(0, settings.get_value("game","volume",0.45))

func _settings() -> void:
	_heading("Настройки игры")
	_label("Скорость игры")
	var speed := OptionButton.new()
	for item in ["×0,5","×1","×1,5","×2"]:
		speed.add_item(item)
	speed.select(SPEEDS.find(battle.game_speed if battle != null else get_tree().get_meta("game_speed",1.0)))
	speed.item_selected.connect(func(i): settings.set_value("game","speed",SPEEDS[i]))
	column.add_child(speed)
	var volume := HSlider.new()
	volume.value = round(AudioServer.get_bus_volume_linear(0)*100)
	var caption := _label("Громкость %d%%" % volume.value)
	volume.value_changed.connect(func(value):
		caption.text = "Громкость %d%%" % value
		settings.set_value("game","volume", value/100.0)
		AudioServer.set_bus_volume_linear(0,value/100.0))
	column.add_child(volume)
	_button("Готово", _back)

func _back() -> void:
	if battle != null:
		if page in ["win","lose"]: return
		if page == "settings":
			battle.game_speed = settings.get_value("game","speed",battle.game_speed)
			if settings.save(SETTINGS) != OK:
				status_text = "Не удалось сохранить настройки."
		if in_pause and page in ["settings","save"]:
			_show("pause")
		else:
			get_tree().paused = false
			queue_free()
		return
	match page:
		"save":
			get_tree().paused = false
			queue_free()
		"settings":
			_apply_settings()
			if settings.save(SETTINGS) != OK:
				_label("Не удалось сохранить настройки.")
				return
			_show("root")
		"brief": _show(previous)
		"campaigns","singles": _show("new")
		"new","load": _show("root")

func _input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed and not event.echo:
		if event.keycode == KEY_F11:
			var window := get_window()
			window.mode = Window.MODE_WINDOWED if window.mode == Window.MODE_FULLSCREEN else Window.MODE_FULLSCREEN
		elif event.keycode == KEY_ESCAPE or (page == "pause" and event.physical_keycode in [KEY_P,KEY_PAUSE]) or (page == "help" and event.keycode == KEY_F1):
			get_viewport().set_input_as_handled()
			_back()

func _slots() -> void:
	var saving := battle != null
	_heading("Сохранить игру" if saving else "Загрузить игру")
	_label("Ячейка")
	var list := ItemList.new()
	list.custom_minimum_size.y = 178
	column.add_child(list)
	var slots := []
	var first := -1
	for i in 6:
		var state := Saves.read(i+1)
		slots.append(state)
		var empty := state.is_empty()
		var broken: bool = not empty and (not state.has("name") or (not saving and (not missions.has(state.mission) or not data.pairs.has(state.pair))))
		var caption := "Пусто"
		if broken:
			caption = "Повреждённое сохранение"
		elif not empty:
			caption = state.name + " · " + state.date
		list.add_item("%d. %s" % [i+1,caption])
		list.set_item_disabled(i, not saving and (empty or broken))
		if first < 0 and (empty if saving else not (empty or broken)):
			first = i
	var field := LineEdit.new()
	field.max_length = 60
	column.add_child(field)
	field.visible = saving
	var status := _label("",14,GOLD)
	var row := HBoxContainer.new()
	column.add_child(row)
	var submit := _button("Сохранить" if saving else "Загрузить", func(): pass, true, row)
	_button("Назад", _back, false, row)
	submit.disabled = true
	var select := func(i: int):
		submit.disabled = false
		status.text = ""
		if saving:
			field.text = slots[i].get("name",battle.title)
	list.item_selected.connect(select)
	if saving and first < 0:
		first = 0
	if first >= 0:
		list.select(first)
		select.call(first)
	else:
		status.text = "Сохранений пока нет."
	submit.pressed.connect(func():
		var i := list.get_selected_items()[0]
		if not saving:
			_start(slots[i].mission, slots[i])
			return
		var title := field.text.strip_edges()
		if title.is_empty():
			status.text = "Введи имя сохранения."
			return
		if not slots[i].is_empty():
			var dialog := ConfirmationDialog.new()
			dialog.dialog_text = "Заменить сохранение в ячейке %d?" % (i+1)
			dialog.ok_button_text = "Заменить"
			dialog.cancel_button_text = "Назад"
			add_child(dialog)
			dialog.confirmed.connect(_save.bind(i+1,title,status))
			dialog.canceled.connect(dialog.queue_free)
			dialog.popup_centered()
		else:
			_save(i+1,title,status))

func _save(slot: int, title: String, status: Label) -> void:
	if Saves.write(slot,Saves.snapshot(battle,title)) == OK:
		status_text = "Игра сохранена в ячейку %d." % slot
		if not in_pause: battle.hud.message(status_text)
		_back()
	else:
		status.text = "Не удалось сохранить игру."


func _quit_battle() -> void:
	get_tree().paused = false
	get_tree().change_scene_to_file("res://menu.tscn")

func _results() -> void:
	var win := page == "win"
	var entries = JSON.parse_string(FileAccess.get_file_as_string("res://generated/missions.json"))
	var sequence: Array = []
	for entry in entries:
		if entry.id == battle.active_id and entry.campaign:
			sequence = entries.filter(func(m): return m.campaign == entry.campaign)
	var next := ""
	for i in range(sequence.size()-1):
		if sequence[i].id == battle.active_id: next = sequence[i+1].id
	var heading := "ПОБЕДА" if win else "ПОРАЖЕНИЕ"
	if win and not sequence.is_empty() and not next: heading = "КАМПАНИЯ ПРОЙДЕНА"
	var result := _label(heading,54 if heading.length()<10 else 30,Color("9fe07a") if win else Color("e0604a"))
	result.add_theme_font_override("font",_font(900,4,true))
	result.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	result.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_label("Время операции: %d мин %d с" % [floori(battle.elapsed/60),int(battle.elapsed)%60])
	_label("Уничтожено противника: %d" % battle.vehicles.filter(func(u): return not u.friendly and u.hp<=0).size())
	_label("Наши потери: %d" % battle.vehicles.filter(func(u): return u.friendly and u.hp<=0).size())
	_label("Захвачено точек: %d / %d" % [battle.hud.flags.filter(func(f): return f.owner=="player").size(),battle.hud.flags.size()])
	var config: Dictionary = battle.hud.source.missions[battle.active_id]
	var summary := _label(config.get(page,"Штаб противника захвачен, переправа в наших руках. Демо-миссия пройдена!" if win else "Наступление захлебнулось."))
	summary.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	if win and next:
		_button("Следующая миссия",func():
			get_tree().set_meta("next_mission",next)
			_quit_battle())
	_button("В главное меню",_quit_battle)
