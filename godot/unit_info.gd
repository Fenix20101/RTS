extends Control

const Vehicle = preload("res://vehicle.gd")
const GOLD := Color("d9b45a")
const MUTED := Color("a7a58f")
var hud
var current: Array = []
var groups := {}
var buttons := {}
var scroll := 0
var max_scroll := 0

func refresh(selected: Array, inspect) -> void:
	var next := selected.duplicate()
	if next.is_empty() and inspect and inspect.visible:
		next.append(inspect)
	if current != next:
		scroll = 0
		current = next
		groups.clear()
		for unit in current:
			var kind = unit.card.type
			if not groups.has(kind):
				groups[kind] = []
			groups[kind].append(unit)
	queue_redraw()

func _gui_input(event: InputEvent) -> void:
	if not event is InputEventMouseButton or not event.pressed:
		return
	if event.button_index in [MOUSE_BUTTON_WHEEL_UP,MOUSE_BUTTON_WHEEL_DOWN]:
		scroll = clampi(scroll + (-40 if event.button_index == MOUSE_BUTTON_WHEEL_UP else 40),0,max_scroll)
		queue_redraw()
	elif event.button_index == MOUSE_BUTTON_LEFT:
		for kind in buttons:
			if buttons[kind].has_point(event.position):
				for unit in current:
					if (unit.card.type == kind) == event.shift_pressed:
						unit.selected = false
				hud.refresh()
				break
	accept_event()

func portrait(unit, area: Rect2) -> void:
	var angle := PI*0.62
	var sprite: Dictionary = unit.sprite
	var body: Array = sprite.stand if unit.infantry else sprite.h
	var frames := [body[roundi(angle*body.size()/TAU)]]
	var offsets := [Vector2.ZERO]
	if sprite.has("t") and not sprite.t.is_empty():
		frames.append(sprite.t[roundi(angle*sprite.t.size()/TAU)])
		var off: Array = sprite.get("to",[0,0])
		offsets.append(Vehicle.project(Vector2(off[0],off[1]).rotated(angle))*3)
	var bounds := Rect2()
	var parts := []
	for i in frames.size():
		var f = frames[i]
		var part := Rect2(offsets[i]-Vector2(f[4],f[5]),Vector2(f[2],f[3]))
		bounds = part if i == 0 else bounds.merge(part)
		parts.append(part)
	var ratio := area.size/bounds.size
	var k := minf(0.9*minf(ratio.x,ratio.y), 3.0 if unit.infantry else 1.6)
	for i in frames.size():
		var f = frames[i]
		var dest := Rect2(area.get_center()+(parts[i].position-bounds.get_center())*k,parts[i].size*k)
		draw_texture_rect_region(unit.atlas,dest,Rect2(f[0],f[1],f[2],f[3]))

func text(value: String,x: float,y: float,px := 12,color := Color("cfcbb5"),bold := false,width := -1.0) -> void:
	draw_string(hud.bold if bold else hud.font,Vector2(x,y-scroll),value,HORIZONTAL_ALIGNMENT_LEFT,width,px,color)

func _draw() -> void:
	buttons.clear()
	if hud.building and current.is_empty():
		var house = hud.building
		text(house.card.name,12,24,16,Color("e4e0cc"),true)
		text("Прочность %d / %d" % [house.hp,house.card.hp],12,46)
		text("Гарнизон %d / %d · U — вывести бойцов" % [house.passengers.size(),house.card.capacity],12,64)
		return
	if current.is_empty():
		text("ЛКМ — выбрать / рамка, ПКМ — идти или атаковать.",12,24,13,MUTED)
		text("A — атака с ходу, F — огонь по площади, S — стоп, H — не стрелять.",12,46,13,MUTED)
		text("Ctrl/Alt+1…9 — назначить группу. F1 — справка.",12,68,13,MUTED)
		max_scroll = 0
	elif current.size() == 1:
		_card(current[0])
	else:
		_multi()
	if max_scroll > 0:
		var h := size.y*size.y/(size.y+max_scroll)
		draw_rect(Rect2(size.x-5,(size.y-h)*scroll/max_scroll,4,h),Color("787962"))

func _multi() -> void:
	text("Выбрано: %d" % current.size(),12,21,12,GOLD)
	var columns := maxi(1,int((size.x-19)/137))
	var i := 0
	for kind in groups:
		var units: Array = groups[kind]
		var u = units[0]
		var x := 12+i%columns*137
		var y := 29+floori(float(i)/columns)*51
		var area := Rect2(x,y-scroll,132,46)
		buttons[kind] = area
		draw_style_box(hud.group_style,area)
		text(u.card.short,x+6,y+15,11,GOLD,true)
		text(u.card.name,x+6,y+32,11,Color("e4e0cc"),false,79)
		portrait(u,Rect2(x+86,y+6-scroll,44,36))
		text("×%d" % units.size(),x+108,y+13,11,Color.WHITE,true)
		var hp := 0.0
		for member in units:
			hp += member.hp/member.stats.hp
		draw_rect(Rect2(x,y+41-scroll,132,5),Color("0a0c08"))
		draw_rect(Rect2(x+1,y+42-scroll,130,3),Color("49493e"))
		draw_rect(Rect2(x+1,y+42-scroll,130*hp/units.size(),3),Color("62d14a"))
		i += 1
	max_scroll = maxi(0,34+51*ceili(float(i)/columns)-int(size.y))

func _card(u) -> void:
	var area := Rect2(12,9-scroll,112,96)
	draw_style_box(hud.portrait_style,area)
	portrait(u,area)
	var x := 136
	var bar_width := minf(size.x-x-12,340)
	text(u.card.name,x,24,16,Color("e4e0cc") if u.friendly else Color("ff8a70"),true)
	text(u.card.caption+("" if u.friendly else " · противник"),x,41,12,MUTED)
	var ratio: float = u.hp/u.stats.hp
	draw_rect(Rect2(x,47-scroll,bar_width,14).grow(1),Color("a7a58f"))
	draw_rect(Rect2(x,47-scroll,bar_width,14),Color("111111"))
	draw_rect(Rect2(x+1,48-scroll,(bar_width-2)*ratio,12),Color("62d14a") if ratio>0.6 else (Color("e5c43a") if ratio>0.3 else Color("e0442e")))
	var hp := "%d / %d" % [ceili(u.hp),u.stats.hp]
	var origin := Vector2(x,58-scroll)
	draw_string(hud.bold,origin+Vector2.ONE,hp,HORIZONTAL_ALIGNMENT_CENTER,bar_width,10,Color.BLACK)
	draw_string(hud.bold,origin,hp,HORIZONTAL_ALIGNMENT_CENTER,bar_width,10,Color.WHITE)
	var rows: Array = u.card.details.duplicate()
	var weapon_index := 0
	for i in rows.size():
		if rows[i].begins_with("Медприпасы") or rows[i].begins_with("Запас снабжения"):
			var capacity: int = u.card.supply
			rows[i] = rows[i].replace("%d / %d" % [capacity,capacity],"%d / %d" % [u.supply,capacity])
		if rows[i].begins_with("Расчёт"):
			rows[i] = "Расчёт: %d / %d · темп %d%%" % [u.passengers.size() if u.friendly else int(u.card.capacity), u.card.capacity, roundi(100 * u.crew_efficiency())]
		if rows[i].begins_with("Пехота "):
			rows[i] = "Пехота %d / %d" % [u.passengers.size(),u.card.capacity]
		if not rows[i].begins_with("•"): continue
		if weapon_index < u.stats.weapons.size():
			var left = u.stats.weapons[weapon_index].get("left")
			if left != null:
				var maximum = u.card.ammo[weapon_index]
				rows[i] = rows[i].replace("%d / %d" % [maximum,maximum],"%d / %d" % [left,maximum])
		weapon_index += 1
	if u.friendly:
		var status := "Движение" if u.route_index < u.route.size() else "Ожидание"
		if u.attack_move and status == "Движение": status = "Атака с ходу"
		if u.target_unit: status = "Ведёт бой"
		if u.ground_order.is_finite(): status = "Огонь по площади"
		if u.service_target:
			var provider = hud.provider_for(u,u.service_target)
			if provider: status = "Лечение" if provider.card.medic else ("Обслуживание" if u==provider else "Пополнение боезапаса")
		if u.dig_time > 0: status = "Окапывается · %d с" % ceili(u.dig_time)
		if u.dug: status = "В окопе"
		if u.setup_remaining > 0: status = "Развёртывание · %.1f с" % u.setup_remaining
		if u.stats.kind == "gun" and u.passengers.is_empty(): status = "Нужен расчёт · выберите пехоту и нажмите ПКМ по орудию"
		if u.hold_fire: status += ", не стреляет"
		if u.is_prone(): status += ", залёг под огнём" if u.stance == "" else ", лежит"
		elif u.stance == "stand": status += ", стоит"
		rows.append("Состояние: %s · Уничтожено: %d" % [status,u.kills])
	var y := 78
	for row in rows:
		var line := ""
		for word in row.split(" "):
			if hud.font.get_string_size(line+word,HORIZONTAL_ALIGNMENT_LEFT,-1,12).x > size.x-x-10:
				text(line,x,y)
				y += 16
				line = ""
			line += word+" "
		text(line,x,y)
		y += 16
	max_scroll = maxi(0,y-int(size.y)-4)
