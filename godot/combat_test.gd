extends RefCounted

const Vehicle = preload("res://vehicle.gd")

static func run(battle) -> bool:
	# Synchronous tests quit before voice playback can finish.
	AudioServer.set_bus_mute(0, true)
	if "--auto-test" in OS.get_cmdline_user_args():
		return auto_fire(battle)
	if "--drive-test" in OS.get_cmdline_user_args():
		return driving(battle)
	if "--full-battle" in OS.get_cmdline_user_args():
		return full_battle(battle)
	if battle.active_id == "training":
		return crews(battle)
	if battle.active_id == "demo":
		return obstacles(battle)
	var a: Vehicle = battle.vehicles[0]
	var b: Vehicle = battle.vehicles[13]
	for unit in battle.vehicles:
		if unit != a and unit != b:
			unit.spawn_at = 100
	a.world_position = Vector2(84.5, 64.5) * battle.tile
	a.position = Vehicle.project(a.world_position)
	b.world_position = a.world_position + Vector2(0, 96)
	b.position = Vehicle.project(b.world_position)
	for i in 120:
		battle.elapsed += 0.05
		battle.simulate(0.05)
	print("Duel HP ", a.hp, "/", b.hp, " angles ", a.turret_angle, "/", b.turret_angle)
	if a.hp >= a.stats.hp or b.hp >= b.stats.hp or absf(a.turret_angle - PI / 2) > 0.06 or a.facing != 0:
		return false
	for i in 300:
		battle.elapsed += 0.05
		battle.simulate(0.05)
	var dead := a if a.hp <= 0 else b
	return dead.hp == 0 and not dead.visible and not dead.controllable() and battle.vehicles[14].wave_time < 0

static func obstacles(battle) -> bool:
	var empty: Vehicle
	var tank: Vehicle
	var soldier: Vehicle
	for unit: Vehicle in battle.vehicles:
		if unit.spawn_at > battle.elapsed: continue
		if unit.stats.empty:
			empty = unit
		if unit.stats.turret and unit.friendly:
			tank = unit
		if unit.infantry and unit.friendly:
			soldier = unit
	for gun: Vehicle in battle.vehicles:
		if gun.stats.kind != "gun" or gun.friendly or gun.passive: continue
		if not gun.kneel_atlas or gun.kneel_frames.size() != 24: return false
		if gun.crew_count() != gun.card.capacity or not gun.crew_atlas or not gun.crew_sprite.has("stand"): return false
	if not empty or not tank or not soldier:
		return false
	empty.selected = true
	if empty.selected or empty.controllable() or battle.order_move(Vector2(300,300)) != 0:
		return false
	for unit in battle.vehicles:
		if unit != soldier and unit != tank and unit != empty:
			unit.spawn_at = 100
	var fences = battle.fences
	for edge: Vector2i in fences.sections.keys():
		var normal := Vector2i.DOWN if edge.x % 2 else Vector2i.RIGHT
		var start := edge - normal
		var end := edge + normal
		if fences.grid.is_point_solid(start) or fences.grid.is_point_solid(end) or fences.sections[edge][4]:
			continue
		var origin: Vector2 = Vector2(start) * battle.tile / 2.0
		var goal: Vector2 = Vector2(end) * battle.tile / 2.0
		if battle.grid.is_point_solid(Vector2i((goal / battle.tile).floor())):
			continue
		soldier.world_position = origin
		soldier.selected = true
		battle.order_move(goal)
		battle.plan_routes()
		if soldier.route.is_empty() or soldier.route[-1] != goal:
			continue
		if soldier.route.has((origin + goal) / 2) or soldier.route.size() == 2:
			return false
		tank.world_position = origin
		tank.facing = (goal - origin).angle()
		tank.route = PackedVector2Array([goal])
		for i in 90:
			battle.simulate(0.05)
		var path: Array = fences.grid.get_id_path(start, end)
		print("Fence ", edge, " detour ", soldier.route.size(), " opened path ", path)
		if fences.sections.has(edge) or path.size() != 3 or empty.active():
			return false
		return round_trip(battle, tank, empty, edge)
	return false

static func round_trip(battle, tank: Vehicle, empty: Vehicle, edge: Vector2i) -> bool:
	var saves = preload("res://menu_saves.gd")
	tank.hp -= 10
	tank.turret_angle = 1.25
	var state: Dictionary = bytes_to_var(var_to_bytes(saves.snapshot(battle, "test")))
	tank.hp = tank.stats.hp
	tank.turret_angle = 0
	var second: Vector2i = battle.fences.sections.keys()[0]
	state.broken.append(second)
	battle.get_tree().set_meta("resume_game", state)
	saves.restore(battle, state)
	return state.broken.has(edge) and not battle.fences.sections.has(second) and not empty.selected \
		and tank.hp == tank.stats.hp - 10 and tank.turret_angle == 1.25

static func full_battle(battle) -> bool:
	if battle.issue_test_order() != 39:
		return false
	for i in 2400:
		battle.elapsed += 0.05
		battle.simulate(0.05)
		if i % 20 != 0:
			continue
		var sides := {}
		for unit in battle.vehicles:
			if unit.hp < unit.stats.hp:
				sides[unit.friendly] = true
		if sides.size() == 2:
			print("Both sides took damage at ", battle.elapsed)
			return true
	return false

static func crews(battle) -> bool:
	var saves = preload("res://menu_saves.gd")
	var soldiers: Array = battle.vehicles.filter(func(u): return u.infantry and u.controllable())
	var dummy: Vehicle = battle.vehicles.filter(func(u): return u.passive and u.stats.kind == "gun")[0]
	if dummy.crew_count() != 0: return false
	var checked := 0
	for gun: Vehicle in battle.vehicles:
		if gun.stats.kind != "gun" or not gun.friendly: continue
		if not gun.kneel_atlas or gun.kneel_frames.size() != 24: return false
		if gun.controllable() or not gun.stats.empty: return false
		var capacity := int(gun.card.capacity)
		if capacity != (2 if gun.card.type == "mounted_mg" else 3): return false
		for i in capacity:
			var soldier: Vehicle = soldiers[i]
			soldier.world_position = gun.world_position + Vector2(48, 0)
			soldier.position = Vehicle.project(soldier.world_position)
			soldier.selected = true
			battle.hud.refresh()
			battle.hud.right_click(gun.world_position, gun)
			for tick in 160:
				if soldier.carrier: break
				battle.simulate(0.05)
			if soldier.visible or soldier.carrier != gun or not gun.controllable() or gun.crew_count() != i + 1: return false
			var rate := (i + 1) * 0.5 if capacity == 2 else minf(1, (i + 1) * 0.35)
			if not is_equal_approx(gun.crew_efficiency(), rate): return false
			if i == 0 and capacity == 2 and gun.setup_remaining <= 0: return false
		var spare: Vehicle = soldiers[capacity]
		spare.selected = true
		battle.hud.refresh()
		battle.hud.right_click(gun.world_position, gun)
		if spare.boarding or spare.carrier: return false
		spare.selected = false
		if capacity == 2:
			dummy.world_position = gun.world_position + Vector2(72, 0)
			dummy.position = Vehicle.project(dummy.world_position)
			gun.facing = 0
			gun.hold_fire = false
			gun.focus_unit = dummy
			gun.setup_remaining = 1.5
			var before := dummy.hp
			for i in 25: battle.simulate(0.05)
			if dummy.hp != before: return false
			for i in 18: battle.simulate(0.05)
			if dummy.hp >= before: return false
			gun.hold_fire = true
		gun.selected = true
		gun.route = PackedVector2Array([gun.world_position + Vector2(24,0)])
		gun.route_index = 0
		var state: Dictionary = bytes_to_var(var_to_bytes(saves.snapshot(battle,"crew")))
		battle.hud.command("exit")
		if gun.selected or gun.active() or not gun.route.is_empty(): return false
		battle.get_tree().set_meta("resume_game",state)
		saves.restore(battle,state)
		if not gun.selected or gun.passengers.size() != capacity or gun.route.is_empty(): return false
		battle.hud.command("exit")
		for i in capacity:
			if not soldiers[i].controllable(): return false
		checked += 1
	print("Crew tests: ",checked)
	return checked == 9

static func driving(battle) -> bool:
	var tank: Vehicle = battle.vehicles[0]
	var enemy: Vehicle = battle.vehicles[13]
	var point: Vector2 = battle.get_canvas_transform() * (enemy.position - Vector2(0,7))
	if not battle.hud.attack_cursor or battle.hud.cursor_at(point) != Input.CURSOR_ARROW: return false
	enemy.show()
	if battle.hud.cursor_at(point) != Input.CURSOR_CAN_DROP: return false
	enemy.hide()
	if battle.hud.cursor_at(point) != Input.CURSOR_ARROW: return false
	var origin := tank.world_position
	tank.selected = true
	battle.order_move(origin + Vector2(240,0))
	battle.plan_routes()
	for i in 80: tank.advance(0.05)
	var speed := tank.drive_speed
	var before := tank.world_position
	battle.order_move(origin)
	battle.plan_routes()
	tank.advance(0.05)
	if speed < tank.speed * 0.9 or tank.drive_speed >= speed or tank.drive_speed == 0 or tank.world_position.x < before.x: return false
	var stopped := false
	for i in 400:
		var old := tank.facing
		tank.advance(0.05)
		if absf(angle_difference(old,tank.facing)) > tank.stats.hullTurn * 0.05 + 0.0001: return false
		if tank.drive_speed == 0 and tank.route_index < tank.route.size(): stopped = true
		if tank.world_position.x < before.x and not stopped: return false
	print("Reverse order: ",speed," px/s, stopped ",stopped,", final distance ",tank.world_position.distance_to(origin))
	if not stopped or tank.world_position.distance_to(origin) > 1: return false
	if battle.issue_test_order() != 39: return false
	while not battle.orders.is_empty(): battle.plan_routes()
	var arrived := 0
	for unit: Vehicle in battle.vehicles:
		if not unit.friendly: continue
		for i in 5200:
			if unit.route_index >= unit.route.size(): break
			unit.advance(0.05)
		if unit.route_index == unit.route.size(): arrived += 1
		else: print("Stalled ",unit.card.name," ",unit.route_index,"/",unit.route.size()," ",unit.world_position," ",unit.route[unit.route_index])
	print("Arrived ",arrived)
	return arrived == 39

static func auto_fire(battle) -> bool:
	var soldier: Vehicle
	var enemy: Vehicle
	for unit: Vehicle in battle.vehicles:
		if unit.infantry and unit.card.type == "rifle" and unit.spawn_at <= battle.elapsed:
			if unit.friendly: soldier = unit
			else: enemy = unit
	if not soldier or not enemy: return false
	for unit: Vehicle in battle.vehicles:
		if unit != soldier and unit != enemy: unit.spawn_at = 100
	enemy.world_position = soldier.world_position + Vector2(48,0)
	enemy.position = Vehicle.project(enemy.world_position)
	enemy.hold_fire = true
	soldier.route = PackedVector2Array([soldier.world_position + Vector2(0,120)])
	var origin := soldier.world_position
	battle.simulate(0.05)
	if soldier.weapon.is_empty() or enemy.is_prone() or enemy.hp != enemy.stats.hp - soldier.weapon.dmg: return false
	for i in 11: battle.simulate(0.05)
	if not enemy.is_prone() or enemy.hp >= enemy.stats.hp or soldier.hp != soldier.stats.hp or soldier.world_position.distance_to(origin) > 5: return false
	soldier.hold_fire = true
	for i in 12: battle.simulate(0.05)
	print("Infantry auto fire, enemy HP ",enemy.hp,", resumed movement ",soldier.world_position.distance_to(origin))
	if soldier.world_position.distance_to(origin) <= 5: return false
	enemy.hold_fire = false
	for i in 10: battle.simulate(0.05)
	if soldier.hp >= soldier.stats.hp or not enemy.is_prone(): return false
	enemy.hold_fire = true
	soldier.stance = "stand"
	soldier.advance(0.5)
	if soldier.is_prone(): return false
	soldier.stance = ""
	if not soldier.is_prone(): return false
	enemy.world_position = soldier.world_position + Vector2(96,0)
	var before := enemy.hp
	battle.combat.apply_hit(soldier, enemy, 8, {"kind":"bullet"})
	if enemy.hp != before - 6: return false
	enemy.world_position = soldier.world_position + Vector2(24,0)
	battle.combat.apply_hit(soldier, enemy, 8, {"kind":"bullet"})
	if enemy.hp != before - 14: return false
	enemy.advance(3.9)
	if not enemy.is_prone(): return false
	enemy.advance(0.2)
	if enemy.is_prone(): return false
	print("Prone recovery, return fire, range and stance checks passed")
	battle.combat.apply_hit(soldier, enemy, enemy.hp)
	return enemy.hp == 0 and not enemy.visible and enemy.under_fire == 0
