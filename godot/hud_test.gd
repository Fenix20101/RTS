extends SceneTree

var failed := false
func _initialize():
	run.call_deferred()

func verify(condition,detail):
	if not condition:
		failed = true
		push_error(detail)

func wait_frames():
	for i in 4: await process_frame

func run():
	var catalog = JSON.parse_string(FileAccess.get_file_as_string("res://generated/missions.json"))
	for entry in catalog:
		set_meta("mission",entry.id)
		change_scene_to_file("res://battle.tscn")
		await wait_frames()
		var b = current_scene
		var h = b.hud
		verify(h.actions.size()==9 and h.tasks.get_child_count()>1,entry.id)
		var selectable = b.vehicles.filter(func(u):return u.controllable())
		print(entry.id," ",b.vehicles.size()," units ",h.tasks.get_child_count()-1," objectives")
		if entry.id=="campaign-ussr":
			b.elapsed = 19
			h.update_mission(0.1)
			verify(h.wave==1 and b.orders.size()==8,"first wave: tanks and infantry")
			for v in b.vehicles:
				if v.reserve==1: v.hp=0
			h.update_mission(0.1)
			b.elapsed+=16
			h.update_mission(0.1)
			verify(h.wave==2,"second wave")
		if entry.id=="demo":
			var saves = preload("res://menu_saves.gd")
			var old = saves.snapshot(b,"legacy")
			old.units.resize(b.vehicles.filter(func(v):return v.reserve==0).size())
			for i in 2:
				old.hud.flags[i].v=100
				old.hud.flags[i].owner="player"
			saves.restore(b,bytes_to_var(var_to_bytes(old)))
			h.update_mission(0.0)
			b.elapsed+=6.1
			h.update_mission(0.0)
			verify(b.orders.size()==7,"crossing A")
			var saved = bytes_to_var(var_to_bytes(saves.snapshot(b,"pending")))
			b.orders.clear()
			saves.restore(b,saved)
			b.elapsed+=2
			h.update_mission(0.0)
			verify(b.orders.size()==13,"crossing B")
			for v in b.vehicles:
				if v.reserve==-2 and v.card.type=="howitzer": verify(v.controllable(),"howitzer crew")
			b.elapsed+=38
			h.update_mission(0.0)
			h.update_mission(0.0)
			verify(b.orders.size()==33 and b.deferred_units.is_empty(),"crossing counterattacks once")
			while not b.orders.is_empty(): b.plan_routes()
			for v in b.vehicles:
				if v.reserve<0 and not v.carrier: verify(not v.route.is_empty(),"route %s %s" % [v.card.type,v.world_position/b.tile])
		if entry.id=="campaign-usa":
			verify(b.deferred_units.size()==22,"airborne reserves")
			b.elapsed=100
			b._process(0.0)
			verify(b.deferred_units.is_empty(),"airborne landing")
		if entry.id in ["campaign-ussr-hill","campaign-usa-outskirts","campaign-ger-ridge"]:
			h.flags[0].v=100; h.flags[0].owner="player"
			h.update_mission(0.1)
			b.elapsed+=13
			h.update_mission(0.1)
			verify(h.wave==1,"reserve")
		if h.wave>0:
			while not b.orders.is_empty(): b.plan_routes()
			for v in b.vehicles:
				if v.reserve==h.wave: verify(v.spawn_at==0 and not v.route.is_empty(),entry.id+" reserve route "+v.card.type)
		if selectable.is_empty():continue
		var u = selectable[0]
		if entry.id=="training":
			var truck = selectable.filter(func(v):return v.card.type=="transport")[0]
			var soldier = selectable.filter(func(v):return v.infantry)[0]
			var medic = selectable.filter(func(v):return v.card.medic)[0]
			var supply = selectable.filter(func(v):return v.card.type=="truck")[0]
			var tank = selectable.filter(func(v):return v.card.type=="medium")[0]
			soldier.hp -= 10
			medic.world_position = soldier.world_position
			medic.selected = true
			h.refresh()
			h.right_click(soldier.world_position,soldier)
			h.service_step(medic,0.1)
			verify(soldier.hp==soldier.stats.hp and medic.supply==medic.card.supply-10,"medic")
			h.stop(medic)
			medic.selected = false
			tank.hp -= 10
			tank.stats.weapons[0].left -= 4
			supply.world_position = tank.world_position
			supply.selected = true
			h.refresh()
			verify(h.service_cursor(tank, 0.0) == Input.CURSOR_DRAG, "combined service repair cursor")
			verify(h.service_cursor(tank, 1.3) == Input.CURSOR_HELP, "combined service reload cursor")
			var damaged_hp = tank.hp
			tank.hp = tank.stats.hp
			verify(h.service_cursor(tank, 0.0) == Input.CURSOR_HELP, "reload-only cursor")
			tank.hp = damaged_hp
			var remaining_ammo = tank.stats.weapons[0].left
			tank.stats.weapons[0].left = tank.card.ammo[0]
			verify(h.service_cursor(tank, 1.3) == Input.CURSOR_DRAG, "repair-only cursor")
			tank.hp = tank.stats.hp
			verify(h.service_cursor(tank, 0.0) == Input.CURSOR_ARROW, "full vehicle cursor")
			tank.hp = damaged_hp
			tank.stats.weapons[0].left = remaining_ammo
			h.right_click(tank.world_position,tank)
			h.service_step(supply,0.1)
			verify(tank.hp==tank.stats.hp and tank.stats.weapons[0].left==tank.card.ammo[0] and supply.supply==supply.card.supply-6,"resupply")
			h.stop(supply)
			supply.selected = false
			soldier.selected = true
			soldier.world_position = truck.world_position
			h.refresh()
			h.right_click(truck.world_position,truck)
			h.update_passenger(soldier)
			verify(soldier.carrier==truck and not soldier.visible,"transport")
			verify(h.infantry_count(truck)==1,"one passenger icon")
			truck.selected = true
			h.command("exit")
			verify(soldier.visible and not soldier.carrier,"exit")
			verify(h.infantry_count(truck)==0,"passenger icon removed")
			truck.selected = false
			var shelter = h.shelters[0]
			soldier.selected = true
			soldier.world_position = shelter.world_position
			h.refresh()
			h.right_click(shelter.world_position,shelter)
			h.update_passenger(soldier)
			verify(soldier.carrier==shelter,"building")
			h.building = shelter
			h.command("exit")
			verify(soldier.visible and not soldier.carrier,"leave building")
		u.selected = true
		h.refresh()
		h.actions.hold.pressed.emit()
		h.actions.stop.pressed.emit()
		if u.infantry:
			h.command("prone")
			verify(u.stance=="prone","prone")
			h.command("stand")
			h.command("dig")
			u.advance(12)
			verify(u.dug,"dig")
		if entry.id != "tank-battle":continue
		verify(u.hold_fire,"hold")
		h.command("amove")
		h.point_order(u.world_position+Vector2(200,20),false)
		verify(b.orders.size()==1 and u.attack_move,"amove")
		h.command("stop")
		verify(b.orders.is_empty(),"stop")
		h.command("face")
		h.point_order(u.world_position+Vector2(0,100),false)
		verify(u.facing != PI/2,"gradual turn")
		for i in 120: u.advance(0.05)
		verify(abs(u.facing-PI/2)<0.01,"face")
		h.command("fire")
		h.point_order(u.world_position+Vector2(0,100),false)
		b.simulate(0.1)
		verify(u.stats.weapons[0].left<u.card.ammo[0],"fire")
		h.command("stop")
		var ev = InputEventMouseButton.new()
		ev.button_index = MOUSE_BUTTON_LEFT
		ev.pressed = true
		ev.position = h.mini.size/2
		h.mini._gui_input(ev)
		verify(b.camera.position.distance_to(u.project(h.mini.extent*b.tile/2))<2,"minimap")
		var k = InputEventKey.new()
		k.ctrl_pressed=true
		h.group(2,k)
		h.hold[0]=4
		h.flags[1].owner="player"
		var saves = preload("res://menu_saves.gd")
		var snapshot = saves.snapshot(b,"HUD test")
		var decoded = bytes_to_var(var_to_bytes(snapshot))
		u.squad=0
		h.flags[1].owner=null
		saves.restore(b,decoded)
		verify(u.squad==2 and h.flags[1].owner=="player","save")
		h.flags[0].v=100; h.flags[0].owner="player"
		h.update_mission(12)
		verify(paused and h.popup.page=="win","result")
		paused=false
	change_scene_to_file("res://menu.tscn")
	await wait_frames()
	await create_timer(0.25).timeout
	print("HUD TEST PASSED" if not failed else "FAILED")
	quit(1 if failed else 0)

