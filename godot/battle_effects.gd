extends Node2D

const Vehicle = preload("res://vehicle.gd")
const TRACE_FADE := 0.055
const EXHAUST_LIFE := 1.05
const WATER := 3
const BRIDGE := 5
const HOUSE := 6
const RUBBLE := 7
const SAND := 8
const MAX_PARTICLES := 1800
const DUST := Color("b4976f")
const SOOT := Color("514c45")

var projectiles: Array[Dictionary] = []
var particles: Array[Dictionary] = []
var marks: Array[Dictionary] = []
var tracks: Array[Dictionary] = []
var wrecks: Array[Dictionary] = []
var defeated: Dictionary = {}
var pending_wrecks: Dictionary = {}
var motion: Dictionary = {}
var terrain: Array
var map_size: Vector2i
var tile: float
var fog
var haze: Texture2D
var cloud: Texture2D
var ground_marks := Node2D.new()
var mark_dirty := false
var view: Rect2

func setup_effects(data: Dictionary, visibility) -> void:
	fog = visibility
	tile = data.tile
	terrain = data.terrain
	map_size = Vector2i(data.width, data.height)
	haze = make_cloud(false)
	cloud = make_cloud(true)
	ground_marks.z_index = -1
	ground_marks.draw.connect(draw_marks)
	add_child(ground_marks)

static func make_cloud(textured: bool) -> ImageTexture:
	var size := 64
	var image := Image.create_empty(size, size, false, Image.FORMAT_RGBA8)
	var noise := FastNoiseLite.new()
	noise.seed = 902
	noise.frequency = 0.14
	for y in size:
		for x in size:
			var radius := (Vector2(x, y) - Vector2.ONE * (size - 1) * 0.5).length() / 31.0
			var grain := noise.get_noise_2d(x, y) if textured else 0.0
			var opacity := pow(maxf(0, 1.0 - radius + grain * 0.2 * (1.0 - minf(1, radius))), 1.65)
			var shade := 0.9 + grain * 0.25
			image.set_pixel(x, y, Color(shade, shade, shade, opacity))
	return ImageTexture.create_from_image(image)

func tile_index(point: Vector2) -> int:
	var cell := Vector2i((point / tile).floor())
	if cell.x < 0 or cell.y < 0 or cell.x >= map_size.x or cell.y >= map_size.y:
		return -1
	return cell.y * map_size.x + cell.x

func seen(point: Vector2) -> bool:
	var index := tile_index(point)
	return index >= 0 and fog.sight[index] > 0

func explored(point: Vector2) -> bool:
	var index := tile_index(point)
	if index < 0:
		return false
	var cell := Vector2i((point / tile).floor())
	return fog.mask.get_pixelv(cell).a < 0.5

func surface_at(point: Vector2) -> int:
	var index := tile_index(point)
	return int(terrain[index]) if index >= 0 else WATER

func launch(unit: Vehicle, weapon: Dictionary, destination: Vector2, target: Vehicle = null) -> Dictionary:
	var kind := "shell"
	match weapon.type:
		"bullet": kind = "bullet"
		"he": kind = "arty"
	if weapon.get("thrown", weapon.type == "frag"):
		kind = "grenade"
	elif weapon.get("rocket", weapon.get("snd", "") in ["panzerschreck", "bazooka_m9"]):
		kind = "rocket"
	var direction := unit.world_position.direction_to(destination)
	var start := unit.world_position
	var z := 1.5 if unit.is_prone() else 6.5
	if kind != "grenade":
		if unit.infantry:
			start += direction * 7
		else:
			var origin: Array = unit.sprite.get("to", [0.0, 0.0])
			var offset := Vector2(origin[0], origin[1]).rotated(unit.facing) if unit.stats.turret else Vector2.ZERO
			var muzzle: Array = weapon.get("muzzle", [])
			var length := float(unit.sprite.get("mr", 15.0))
			z = float(unit.sprite.get("mz", 8.0))
			if muzzle.size() == 3:
				length = muzzle[0]
				offset += direction.orthogonal() * muzzle[1]
				z = muzzle[2]
			elif kind == "bullet":
				length *= 0.55
			start += offset + direction * length
	var distance := start.distance_to(destination)
	var speed := 1300.0 if kind == "bullet" else float(weapon.get("speed", 700.0))
	var duration := maxf(0.03, distance / maxf(1, speed))
	var arc := 0.0
	if kind == "arty":
		duration = 1.4 + distance / 420.0
		arc = distance * 0.3
	elif kind == "grenade":
		duration = maxf(0.5, duration)
		arc = 18.0
		z = 4.0
	var end_z := 0.0 if target == null else (4.0 if target.infantry else 6.0)
	if target and target.is_prone(): end_z = 1.5
	if kind == "arty":
		end_z = 0.0
	var target_kind: String = "" if target == null else target.stats.kind
	var ricochet: bool = target != null and target_kind != "inf" and weapon.get("pen", 0) < target.stats.armor
	var shot := {
		"a": start, "b": destination, "z0": z, "z1": end_z, "arc": arc, "kind": kind,
		"time": 0.0, "duration": duration, "target": target_kind, "ricochet": ricochet,
		"ground_burst": weapon.get("softSplash", 0.0), "splash": weapon.get("splash", 0.0),
		"shell_style": weapon.get("grenadeStyle", "round"),
		"mg": kind == "bullet" and weapon.get("burst", 0) >= 5, "bright": true,
		"wrecks": [], "visual_only": false,
	}
	projectiles.append(shot)
	muzzle_flash(shot, direction)
	if kind == "bullet":
		# The combat simulation keeps its normal damage and ammunition accounting.
		for i in range(1, mini(int(weapon.get("burst", 1)), 8)):
			var tracer := shot.duplicate()
			tracer.time = -float(weapon.get("gap", 0.08)) * i
			tracer.b += direction.orthogonal() * randf_range(-6, 6)
			tracer.bright = i % 3 == 0
			tracer.visual_only = true
			tracer.wrecks = []
			projectiles.append(tracer)
	return shot

func muzzle_flash(shot: Dictionary, direction: Vector2) -> void:
	if shot.kind == "grenade" or not seen(shot.a):
		return
	var small: bool = shot.kind == "bullet"
	var size := 2.3 if small else (4.5 if shot.kind == "rocket" else 7.0)
	emit_particle("muzzle", shot.a, size, 0.065 if small else 0.11, Color("fff0b5"), shot.z0, 0, direction)
	if not small:
		for i in 5:
			emit_particle("smoke", shot.a, randf_range(3, 5), randf_range(0.48, 1.1),
				Color("b0a698"), shot.z0, randf_range(5, 14), direction.rotated(randf_range(-0.55, 0.55)) * randf_range(15, 50))

func emit_particle(kind: String, point: Vector2, size: float, life: float, color: Color,
		z: float = 0.0, vz: float = 0.0, velocity := Vector2.ZERO) -> void:
	if particles.size() >= MAX_PARTICLES:
		return
	particles.append({"kind": kind, "p": point, "size": size, "life": life, "total": life,
		"color": color, "z": z, "vz": vz, "v": velocity, "spin": randf_range(-PI, PI)})

func surface_hit(point: Vector2, scale: float, direction := Vector2.ZERO) -> void:
	var surface := surface_at(point)
	var water := surface == WATER
	var dust := DUST
	if water:
		dust = Color("bed9d9")
		emit_particle("ripple", point, maxf(4.0, scale * 15), 0.45 + scale * 0.42, Color("b5d7d9"))
	elif surface == HOUSE or surface == RUBBLE or surface == BRIDGE:
		dust = Color("aaa193")
	elif surface == SAND or scale < 0.5:
		dust = Color("c6aa78")
	for jet in ceili(3.0 * scale):
		var angle := randf() * TAU if direction == Vector2.ZERO else direction.angle() + randf_range(-0.7, 0.7)
		var drift := Vector2.from_angle(angle) * randf_range(17, 40) * scale
		emit_particle("dust", point, randf_range(3, 5) * maxf(0.65, scale), randf_range(0.4, 0.85),
			dust, 1, randf_range(24, 55) * scale, drift)
		for i in (6 if water else 5):
			var velocity := drift + Vector2.from_angle(randf() * TAU) * randf_range(3, 25) * scale
			emit_particle("drop" if water else "debris", point, randf_range(0.8, 1.7) * maxf(0.65, scale),
				randf_range(0.32, 0.75), Color("e1f4ef") if water else dust.darkened(0.48), 1,
				randf_range(30, 103) * (0.55 + scale * 0.45), velocity)

func hot_fragments(point: Vector2, scale: float, direction: Vector2, metal: bool) -> void:
	for i in ceili(16 * scale):
		var angle := direction.angle() + randf_range(-1.05, 1.05) if metal else randf() * TAU
		var fast := i < 9 * scale
		var velocity := Vector2.from_angle(angle) * randf_range(65, 145) * maxf(0.6, scale)
		emit_particle("spark" if fast else "ember", point, randf_range(0.55, 1.35) * maxf(0.7, scale),
			randf_range(0.14, 0.4) if fast else randf_range(0.32, 0.74), Color("ffaf61"), 5,
			randf_range(20, 98) * maxf(0.6, scale), velocity if fast else velocity * 0.55)

func explosion(point: Vector2, scale: float, fire := false, crater := false) -> void:
	var water := surface_at(point) == WATER
	emit_particle("flash", point, (9 if water else 15) * scale, 0.13, Color("ffce85"), 4)
	surface_hit(point, scale)
	if water:
		return
	if crater and surface_at(point) != BRIDGE:
		add_mark("crater", point, scale * 9.0)
	hot_fragments(point, scale, Vector2.ZERO, false)
	for i in ceili(11 * scale):
		var angle := (i + randf()) / ceili(11 * scale) * TAU
		emit_particle("dust", point, randf_range(4, 8) * scale, randf_range(0.7, 1.5), DUST, 1,
			randf_range(1, 6), Vector2.from_angle(angle) * randf_range(46, 103) * scale)
		var soot := fire or i % 3 == 0
		emit_particle("smoke", point + Vector2(randf_range(-7, 7), randf_range(-7, 7)) * scale,
			randf_range(5, 10) * scale, randf_range(1.7, 4.2) if soot else randf_range(1.0, 2.5),
			SOOT if soot else Color("968374"), randf_range(3, 10),
			randf_range(29, 55) * scale if soot else randf_range(8, 25), Vector2(randf_range(-10, 22), randf_range(-15, 13)))
		if i % 2 == 0:
			emit_particle("fire", point + Vector2(randf_range(-5, 5), randf_range(-5, 5)),
				randf_range(5, 10) * scale, randf_range(0.22, 0.70 if fire else 0.46), Color("ff9f45"),
				3, randf_range(18, 54) * scale, Vector2.from_angle(angle) * 24)

func impact(shot: Dictionary) -> void:
	var point: Vector2 = shot.b
	if seen(point):
		var direction: Vector2 = shot.a.direction_to(point)
		match shot.kind:
			"arty": explosion(point, 1.45, false, true)
			"rocket", "grenade": explosion(point, 0.82, false, true)
			_:
				if shot.target == "veh" or shot.target == "gun":
					var scale := 0.46 if shot.kind == "bullet" else 1.0
					emit_particle("flash", point, scale * 5, 0.065, Color("fff3cc"), 6)
					hot_fragments(point, scale, -direction if shot.ricochet else direction, true)
					if scale >= 1.0:
						for i in 3:
							emit_particle("smoke", point, randf_range(2.5, 4.5), randf_range(0.48, 1.0),
								Color("b2aaa1"), 7, randf_range(10, 24), direction * randf_range(8, 18))
				elif shot.target == "inf" and shot.kind == "bullet":
					# Brief impact flecks at the scale of the infantry sprite.
					for i in 4:
						emit_particle("debris", point, 0.85, 0.22, Color("73362b"), 5, randf_range(12, 31),
							direction.rotated(randf_range(-0.7, 0.7)) * randf_range(15, 36))
					add_mark("blood", point + direction * 3, 2.6)
				elif not shot.visual_only and (shot.splash > 0 or shot.ground_burst > 0):
					explosion(point, 0.8, false, true)
				else:
					surface_hit(point, 0.42 if shot.kind == "bullet" else 0.9, direction)
	for unit: Vehicle in shot.wrecks:
		create_wreck(unit)

func build_casualty_sprite(unit: Vehicle, destroyed: bool) -> Node2D:
	var wreck := Node2D.new()
	wreck.position = Vehicle.project(unit.world_position)
	var tint := Color("696056") if destroyed else Color.WHITE
	if unit.infantry:
		var frames: Array = unit.sprite.get("prone", unit.sprite.stand) if destroyed or unit.is_prone() else unit.sprite.stand
		add_wreck_frame(wreck, unit, frames[unit.direction(frames.size())], Vector2.ZERO, tint)
		return wreck
	var hull: Array = unit.sprite.h
	add_wreck_frame(wreck, unit, hull[unit.direction(hull.size())], Vector2.ZERO, tint)
	if unit.sprite.has("t") and not unit.sprite.t.is_empty():
		var turret: Array = unit.sprite.t
		var offset: Array = unit.sprite.get("to", [0.0, 0.0])
		var anchor := Vehicle.project(Vector2(offset[0], offset[1]).rotated(unit.facing))
		var index := wrapi(roundi(unit.turret_angle * turret.size() / TAU), 0, turret.size())
		add_wreck_frame(wreck, unit, turret[index], anchor, tint)
	return wreck

func prepare_wreck(unit: Vehicle) -> void:
	if pending_wrecks.has(unit) or defeated.has(unit) or unit.atlas == null:
		return
	# Keep the last hull visible until the incoming projectile reaches it.
	var sprite := build_casualty_sprite(unit, false)
	unit.get_parent().add_child(sprite)
	sprite.visible = seen(unit.world_position)
	pending_wrecks[unit] = sprite

func create_wreck(unit: Vehicle, ignite := true) -> void:
	if defeated.has(unit) or unit.atlas == null:
		return
	defeated[unit] = true
	motion.erase(unit)
	if pending_wrecks.has(unit):
		pending_wrecks[unit].hide()
		pending_wrecks[unit].queue_free()
		pending_wrecks.erase(unit)
	var wreck := build_casualty_sprite(unit, true)
	unit.get_parent().add_child(wreck)
	wreck.visible = explored(unit.world_position)
	var burns := ignite and not unit.infantry
	wrecks.append({"node": wreck, "p": unit.world_position, "burn": 56.0 if burns else 0.0, "next": 0.0})
	if burns and seen(unit.world_position):
		explosion(unit.world_position, 1.4 if unit.stats.kind == "veh" else 0.9, true)

static func add_wreck_frame(wreck: Node2D, unit: Vehicle, frame: Array, anchor: Vector2, tint: Color) -> void:
	var sprite := Sprite2D.new()
	sprite.texture = unit.atlas
	sprite.centered = false
	sprite.region_enabled = true
	sprite.region_rect = Rect2(frame[0], frame[1], frame[2], frame[3])
	sprite.region_filter_clip_enabled = true
	var factor := float(frame[6]) if frame.size() > 6 else unit.default_scale
	sprite.scale = Vector2.ONE / factor
	sprite.position = anchor
	sprite.offset = -Vector2(frame[4], frame[5])
	sprite.modulate = tint
	wreck.add_child(sprite)

func add_mark(kind: String, point: Vector2, size: float, angle := 0.0) -> void:
	var layer := tracks if kind == "tracks" else marks
	if layer.size() >= 1200:
		layer.pop_front()
	layer.append({"kind": kind, "p": point, "size": size, "angle": angle})
	mark_dirty = true

func vehicle_effects(unit: Vehicle, before: Vector2, dt: float) -> void:
	var point := unit.world_position
	if not seen(point):
		motion.erase(unit)
		return
	var state: Dictionary = motion.get_or_add(unit, {"distance": 0.0, "smoke": 0.0})
	state.distance += before.distance_to(point)
	if state.distance >= 6.0:
		state.distance = fmod(state.distance, 6.0)
		var surface := surface_at(point)
		var tracked: bool = unit.stats.get("tracked", unit.stats.get("radio", false))
		if surface != WATER and surface != BRIDGE:
			add_mark("tracks", point, maxf(3.0, unit.stats.radius * (0.67 if tracked else 0.54)), unit.facing)
		var dust_origin := before
		if tracked:
			# The -45 degree hull frame faces screen-right. Its pivot measures the rear overhang.
			var side: Array = unit.sprite.h[roundi(unit.sprite.h.size() * 0.875)]
			var scale_factor: float = side[6] if side.size() > 6 else unit.default_scale
			var rear_distance: float = side[4] / (scale_factor * sqrt(2.0))
			dust_origin = point - Vector2.from_angle(unit.facing) * rear_distance
			surface = surface_at(dust_origin)
		if (surface == 4 or surface == SAND) and seen(dust_origin):
			emit_particle("dust", dust_origin, randf_range(3.5, 5.0), 0.65, DUST, 0, 6)
	state.smoke -= dt
	if unit.hp < unit.stats.hp * 0.35 and state.smoke <= 0.0:
		state.smoke = 0.3
		emit_particle("smoke", point, randf_range(4, 7), randf_range(1.5, 3.0), Color("847d70"),
			8, 12, Vector2(7, -2))

func draw_crater(size: float, point: Vector2) -> void:
	ground_marks.draw_set_transform(point, 0, Vector2(1, 0.55))
	ground_marks.draw_texture_rect(cloud, Rect2(-size * 1.7, -size * 1.7, size * 3.4, size * 3.4),
		false, Color(0.25, 0.20, 0.15, 0.75))
	var rim := PackedVector2Array()
	var bowl := PackedVector2Array()
	var rim_colors := PackedColorArray()
	var bowl_colors := PackedColorArray()
	var seed := point.x * 0.137 + point.y * 0.21
	for i in 18:
		var angle := TAU * float(i) / 18
		var direction := Vector2.from_angle(angle)
		var rough := 1.0 + 0.11 * sin(i * 3.3 + seed) + 0.07 * cos(i * 1.7 - seed)
		var light := 0.43 + 0.14 * direction.dot(Vector2(-0.7, -0.7))
		rim.append(direction * size * 1.07 * rough)
		bowl.append(direction * size * 0.76 * rough + Vector2(0, size * 0.05))
		rim_colors.append(Color(light, light * 0.78, light * 0.52, 0.9))
		bowl_colors.append(Color(light * 0.57, light * 0.43, light * 0.31, 0.94))
	ground_marks.draw_polygon(rim, rim_colors)
	ground_marks.draw_polygon(bowl, bowl_colors)
	for i in 9:
		var angle := i * 2.4 + seed
		var distance := size * (1.13 + 0.32 * absf(sin(i * 5.7 + seed)))
		var dirt := Vector2.from_angle(angle) * distance
		ground_marks.draw_circle(dirt, maxf(0.45, size * 0.07), Color(0.29, 0.20, 0.12, 0.64))

func draw_marks() -> void:
	for mark in tracks + marks:
		var point := Vehicle.project(mark.p)
		var size: float = mark.size
		match mark.kind:
			"crater":
				draw_crater(size, point)
			"blood":
				ground_marks.draw_set_transform(point, 0, Vector2(1, 0.55))
				ground_marks.draw_circle(Vector2.ZERO, size, Color(0.32, 0.12, 0.09, 0.54), true, -1, true)
			"tracks":
				var axis := Vector2.from_angle(mark.angle)
				for side in [-1, 1]:
					var offset: Vector2 = axis.orthogonal() * size * side
					var a := Vehicle.project(mark.p + offset - axis * 2.5)
					var b := Vehicle.project(mark.p + offset + axis * 2.5)
					ground_marks.draw_line(a, b, Color(0.26, 0.20, 0.12, 0.36), 2.4, true)
		ground_marks.draw_set_transform(Vector2.ZERO)

func tick_effects(dt: float) -> void:
	var redraw := not projectiles.is_empty() or not particles.is_empty()
	for i in range(projectiles.size() - 1, -1, -1):
		var shot := projectiles[i]
		var before: float = shot.time
		shot.time += dt
		if before < 0 and shot.time >= 0:
			muzzle_flash(shot, shot.a.direction_to(shot.b))
		if before < shot.duration and shot.time >= shot.duration:
			impact(shot)
		var linger := EXHAUST_LIFE if shot.kind == "rocket" else TRACE_FADE
		if shot.time >= shot.duration + linger:
			projectiles.remove_at(i)
	for i in range(particles.size() - 1, -1, -1):
		var particle := particles[i]
		particle.life -= dt
		if particle.life <= 0.0:
			particles[i] = particles[-1]
			particles.pop_back()
			continue
		particle.p += particle.v * dt
		particle.z = maxf(0, particle.z + particle.vz * dt)
		particle.v *= exp(-dt * (1.2 if particle.kind == "dust" else 2.5))
		if particle.kind in ["spark", "ember", "debris", "drop"]:
			if particle.z <= 0 and particle.vz < 0:
				particle.v *= 0.35
				particle.vz = 0.0
				if particle.kind == "drop":
					particle.life = 0.0
			else:
				particle.vz -= 255 * dt
		else:
			particle.vz *= exp(-dt * 1.8)
	for wreck in wrecks:
		wreck.node.visible = explored(wreck.p)
		if wreck.burn <= 0.0:
			continue
		wreck.burn -= dt
		wreck.next -= dt
		if wreck.next > 0.0 or not seen(wreck.p):
			continue
		var hot: bool = wreck.burn > 20.0
		wreck.next = 0.1 if hot else 0.27
		var point: Vector2 = wreck.p + Vector2(randf_range(-4, 4), randf_range(-4, 4))
		emit_particle("smoke", point, randf_range(6, 10), randf_range(3, 6), SOOT if hot else Color("817a70"),
			9, randf_range(16, 26), Vector2(randf_range(4, 12), -2))
		if hot:
			emit_particle("fire", point, randf_range(4, 7), randf_range(0.3, 0.6), Color("fb9c45"), 5, 15)
	for unit: Vehicle in pending_wrecks:
		pending_wrecks[unit].visible = seen(unit.world_position)
	if redraw or not particles.is_empty():
		queue_redraw()
	if mark_dirty:
		ground_marks.queue_redraw()
		mark_dirty = false

static func projected(point: Vector2, z: float) -> Vector2:
	return Vehicle.project(point) - Vector2(0, z)

static func shot_point(shot: Dictionary, phase: float) -> Vector2:
	return projected(shot.a.lerp(shot.b, phase),
		lerpf(shot.z0, shot.z1, phase) + shot.arc * 4.0 * phase * (1.0 - phase))

func draw_exhaust(shot: Dictionary) -> void:
	var from := maxf(0.0, shot.time - EXHAUST_LIFE)
	var to := minf(shot.time, shot.duration)
	if to <= from:
		return
	var start := shot_point(shot, from / shot.duration)
	var end := shot_point(shot, to / shot.duration)
	var axis := start.direction_to(end)
	var normal := axis.orthogonal()
	var length := start.distance_to(end)
	if length < 1.0 or not view.intersects(Rect2(start, end - start).abs().grow(28)):
		return
	var count := clampi(ceili(length / 4.0), 2, 64)
	var last := Vector2.ZERO
	var last_radius := 0.0
	var last_alpha := 0.0
	var last_seen := false
	var edge := Color(0.76, 0.72, 0.65, 0.0)
	for i in range(count + 1):
		var u := float(i) / count
		var time := lerpf(from, to, u)
		var age: float = shot.time - time
		var wave: float = time * 38 + shot.a.x * 0.08 + shot.a.y * 0.06
		var curl := (sin(wave) + 0.45 * sin(wave * 2.1 + age * 4)) * age * 3.2
		var point := start.lerp(end, u) + Vector2(10, -8) * age + normal * curl
		var radius := (0.9 + age * 5.2 + minf(1, age * 6) * (1.1 + sin(wave * 1.65) * 0.68)) * minf(1, 0.16 + u * 10)
		var alpha := 0.52 * pow(maxf(0, 1.0 - age / EXHAUST_LIFE), 1.6) * minf(1, u * 8)
		var visible := seen(shot.a.lerp(shot.b, time / shot.duration))
		if i > 0 and (visible or last_seen):
			var before := Color(0.8, 0.77, 0.70, last_alpha)
			var after := Color(0.8, 0.77, 0.70, alpha)
			for side in [-1, 1]:
				draw_primitive(PackedVector2Array([last, point, point + normal * radius * side, last + normal * last_radius * side]),
					PackedColorArray([before, after, edge, edge]), PackedVector2Array())
		last = point
		last_radius = radius
		last_alpha = alpha
		last_seen = visible

func draw_projectile(shot: Dictionary) -> void:
	if shot.time < 0 or shot.time >= shot.duration + TRACE_FADE:
		return
	var phase := minf(1.0, shot.time / shot.duration)
	var point := shot_point(shot, phase)
	if not view.has_point(point) or not seen(shot.a.lerp(shot.b, phase)):
		return
	if shot.kind == "grenade":
		if phase >= 1:
			return
		sprite_glow(Vehicle.project(shot.a.lerp(shot.b, phase)), 5, Color(0.12, 0.10, 0.07, 0.7), haze)
		draw_set_transform(point, phase * TAU * 1.5)
		if shot.shell_style == "stick":
			draw_rect(Rect2(-2.2, -0.5, 4.3, 1.0), Color("69513b"))
			draw_rect(Rect2(0.6, -1.02, 2.0, 2.04), Color("373b30"))
		else:
			draw_circle(Vector2.ZERO, 1.75, Color("34382e"), true, -1, true)
			draw_rect(Rect2(-0.55, -2.05, 1.1, 1.1), Color("969984"))
		draw_set_transform(Vector2.ZERO)
		return
	var bullet: bool = shot.kind == "bullet"
	var rocket: bool = shot.kind == "rocket"
	var artillery: bool = shot.kind == "arty"
	var fade := clampf((shot.duration + TRACE_FADE - shot.time) / TRACE_FADE, 0, 1)
	var distance: float = maxf(1.0, shot.a.distance_to(shot.b))
	var tail := 13.0 if rocket else (23.0 if artillery else 38.0)
	if bullet:
		tail = (21.0 if shot.mg else 26.0) if shot.bright else 10.0
	var tail_phase := maxf(0.0, phase - tail * fade / distance)
	var planar := Vehicle.project(shot.b - shot.a)
	planar.y -= float(shot.z1 - shot.z0) + float(shot.arc) * 4.0 * (1.0 - 2.0 * phase)
	# Motion blur follows the instantaneous screen velocity, including the arc.
	var start := point - planar * (phase - tail_phase)
	if start.distance_squared_to(point) > 0.01:
		var width := 1.2
		if bullet:
			width = (0.46 if shot.mg else 0.65) if shot.bright else 0.33
		elif rocket:
			width = 1.15
		var opacity := fade * (1.0 if shot.bright else 0.36)
		draw_trace(start, point, width * 2.15, opacity * 0.16)
		draw_trace(start, point, width, opacity)
	if bullet or phase >= 1:
		return
	var length := 10.5 if artillery else (8.5 if rocket else 9.0)
	draw_shell_head(point, planar.normalized(), length, 0.93 if artillery else 0.78)

func draw_trace(start: Vector2, end: Vector2, width: float, opacity: float) -> void:
	var axis := start.direction_to(end)
	var normal := axis.orthogonal() * width * 0.5
	var shoulder := end - axis * minf(width * 3.5, start.distance_to(end) * 0.32)
	var hot := Color(1.0, 0.84, 0.52, opacity)
	var tail := Color(1.0, 0.46, 0.15, 0.0)
	draw_primitive(PackedVector2Array([start + normal * 0.28, shoulder + normal,
		shoulder - normal, start - normal * 0.28]), PackedColorArray([tail, hot, hot, tail]), PackedVector2Array())
	draw_primitive(PackedVector2Array([shoulder + normal, end, shoulder - normal]),
		PackedColorArray([hot, Color(1, 0.97, 0.82, opacity), hot]), PackedVector2Array())

func draw_shell_head(point: Vector2, direction: Vector2, length: float, width: float) -> void:
	if direction == Vector2.ZERO:
		return
	var forward := direction * length
	var margin := direction.orthogonal() * width
	var rear := point - forward * 0.75
	var shoulder := point - forward * 0.16
	var tip := point + forward * 0.25
	var warm := Color("f6ae57")
	var hot := Color("fff3c9")
	draw_primitive(PackedVector2Array([rear - margin * 0.55, shoulder - margin,
		shoulder + margin, rear + margin * 0.55]), PackedColorArray([warm, hot, hot, warm]), PackedVector2Array())
	draw_primitive(PackedVector2Array([shoulder - margin, tip, shoulder + margin]),
		PackedColorArray([hot, Color("fffbea"), hot]), PackedVector2Array())

func sprite_glow(point: Vector2, size: float, color: Color, texture: Texture2D, stretch := 1.0) -> void:
	var dimensions := Vector2(size, size * stretch)
	draw_texture_rect(texture, Rect2(point - dimensions * 0.5, dimensions), false, color)

func draw_particle(particle: Dictionary) -> void:
	if particle.life <= 0.0 or not seen(particle.p):
		return
	var point := projected(particle.p, particle.z)
	if not view.has_point(point):
		return
	var k: float = particle.life / particle.total
	var size: float = particle.size
	var color: Color = particle.color
	match particle.kind:
		"smoke", "dust", "fire":
			var smoke: bool = particle.kind == "smoke"
			var dust: bool = particle.kind == "dust"
			color.a = (0.79 if smoke else 0.78) * k * minf(1, (1.0 - k) * 5.0 + (0.0 if smoke else 0.35))
			sprite_glow(point, size * (2.1 + (1.0 - k) * 2.35), color, cloud, 0.76 if dust else 1.16)
			if not smoke and not dust:
				sprite_glow(point, size * (1.4 + (1.0 - k)), Color(1.0, 0.88, 0.62, k * 0.92), haze)
		"muzzle", "flash":
			color.a = k * k
			sprite_glow(point, size * (3.0 + (1.0 - k) * 2.0), color, haze)
			if particle.kind == "muzzle":
				var forward := Vehicle.project(particle.v).normalized()
				var across := forward.orthogonal() * size * 0.26
				draw_colored_polygon(PackedVector2Array([point - forward * size * 0.4,
					point + across, point + forward * size * 2.45, point - across]), color)
		"ripple":
			color.a = k * k * 0.7
			draw_set_transform(point, 0, Vector2(1, 0.5))
			var radius := size * (0.19 + 1.16 * (1.0 - k))
			draw_arc(Vector2.ZERO, radius, 0, TAU, 30, color, 0.72, true)
			draw_arc(Vector2.ZERO, radius * 0.71, 0, TAU, 24, Color(color, color.a * 0.55), 0.6, true)
			draw_set_transform(Vector2.ZERO)
		"spark", "drop":
			var velocity := projected(particle.v, particle.vz)
			var tail := velocity.limit_length(160.0) * (0.056 if particle.kind == "spark" else 0.032)
			var width := tail.normalized().orthogonal() * size * 0.55
			color.a = minf(1, k * 1.65)
			if tail.length_squared() > 0.002:
				draw_colored_polygon(PackedVector2Array([point + width, point - tail, point - width]), color)
			draw_circle(point, size * 0.43, Color(1.0, 0.94, 0.72, color.a) if particle.kind == "spark" else color, true, -1, true)
		_:
			color.a = minf(1, k * 1.65)
			draw_set_transform(point, particle.spin + (1.0 - k) * 5.0)
			draw_rect(Rect2(-size * 0.5, -size * 0.4, size, size * 0.8), color)
			draw_set_transform(Vector2.ZERO)

func _draw() -> void:
	var transform := get_canvas_transform().affine_inverse()
	var screen := get_viewport_rect()
	view = Rect2(transform * screen.position, transform * screen.end - transform * screen.position).abs().grow(100)
	for shot in projectiles:
		if shot.kind == "rocket":
			draw_exhaust(shot)
	for shot in projectiles:
		draw_projectile(shot)
	for particle in particles:
		draw_particle(particle)

