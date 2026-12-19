extends Node2D

const ASSETS := "res://generated/assets/audio/"
const AMBIENCE := {"field": 0.30, "forest": 0.24, "village": 0.24, "river": 0.30}

var catalog: Dictionary
var voices: Dictionary
var clips: Dictionary
var cycles: Dictionary
var levels: Dictionary
var layers: Dictionary
var next_mix := 0.0
var map: Dictionary
var camera: Camera2D
var speech := AudioStreamPlayer.new()
var speech_end := 0.0
var speech_order := ""
var last_reply := 0
var active_effects := 0
var last_effect: Dictionary

func setup(data: Dictionary, listener: Camera2D) -> void:
	map = data
	camera = listener
	catalog = read_json("res://generated/audio.json")
	voices = read_json(ASSETS + "voice-replies.json")
	add_child(speech)
	for id in AMBIENCE:
		var original := clip("ambience-" + id) as AudioStreamWAV
		if not original: continue
		var stream := original.duplicate() as AudioStreamWAV
		stream.loop_mode = AudioStreamWAV.LOOP_FORWARD
		stream.loop_end = roundi(stream.get_length() * stream.mix_rate)
		var player := AudioStreamPlayer2D.new()
		player.stream = stream
		player.max_distance = 10000.0
		player.volume_db = -80.0
		add_child(player)
		layers[id] = player
		levels[id] = 0.0
		player.play(randf() * stream.get_length())

func read_json(path: String) -> Dictionary:
	if not FileAccess.file_exists(path): return {}
	var data: Variant = JSON.parse_string(FileAccess.get_file_as_string(path))
	return data if data is Dictionary else {}

func clip(id: String) -> AudioStream:
	if not clips.has(id):
		var path := ASSETS + id + ".wav"
		clips[id] = load(path) if ResourceLoader.exists(path) else null
	return clips[id]

func reply(unit, order := "select") -> void:
	if not is_instance_valid(unit) or not unit.controllable() or AudioServer.is_bus_mute(0): return
	var now := Time.get_ticks_msec()
	if speech.playing and (order == "select" or (speech_order != "select" and now - last_reply < 650)): return
	var faction: String = unit.stats.get("faction", "")
	var lines: Array = voices.get(faction, {}).get(order, [])
	if lines.is_empty(): return
	var stream := clip(("radio-" if unit.stats.get("radio", false) else "voice-") + faction)
	if not stream: return
	var key := faction + ":" + order
	var bank: Dictionary = cycles.get_or_add(key, {"remaining": [], "last": -1})
	var remaining: Array = bank.remaining
	if remaining.is_empty():
		remaining.append_array(range(lines.size()))
		remaining.shuffle()
		if remaining.size() > 1 and remaining.back() == bank.last:
			remaining.push_front(remaining.pop_back())
	var index: int = remaining.pop_back()
	bank.last = index
	var line: Array = lines[index]
	speech.stream = stream
	speech.volume_db = linear_to_db(0.43 if unit.stats.get("radio", false) else 0.68)
	speech_end = line[0] + line[1]
	speech_order = order
	last_reply = now
	speech.play(line[0])

func motor(unit) -> void:
	var profile: Array = catalog.get("motors", {}).get(unit.stats.get("faction", ""), {}).get(unit.stats.get("motor", ""), [])
	if profile.is_empty(): return
	play_at("engine-" + profile[0], unit.position, 0.29, 34, profile[1])

func fire(weapon: Dictionary, origin: Vector2, speed: float) -> void:
	var id: String = weapon.get("snd", "")
	var profile: Dictionary = catalog.get("shots", {}).get(id, {})
	if profile.is_empty(): return
	for index in range(int(weapon.get("burst", 1))):
		var take := "shot-%s-%d" % [id, randi_range(0, 2)]
		var delay := index * float(weapon.get("gap", 0.08)) / maxf(0.1, speed)
		if delay > 0:
			get_tree().create_timer(delay, false).timeout.connect(
				play_at.bind(take, origin, profile.level, profile.reach), CONNECT_ONE_SHOT)
		else:
			play_at(take, origin, profile.level, profile.reach)

func impact(weapon: Dictionary, point: Vector2, ricochet := false) -> void:
	if weapon.type == "bullet": return
	var profile: Dictionary = catalog.get("shots", {}).get(weapon.get("snd", ""), {})
	if profile.get("autocannon", false):
		effect("autocannon_impact", point)
	elif ricochet:
		effect("ricochet", point)
	elif weapon.get("indirect", false):
		effect("explode", point)
	else:
		effect("explode_small", point)

func effect(id: String, point: Vector2) -> void:
	var now := Time.get_ticks_msec()
	if now - int(last_effect.get(id, -1000)) < 60: return
	last_effect[id] = now
	play_at("effect-" + id, point, 0.60, 55)

func play_at(id: String, point: Vector2, level: float, reach: float, pitch := 1.0) -> void:
	if AudioServer.is_bus_mute(0) or active_effects >= 48 or not camera: return
	var distance: float = point.distance_to(camera.get_screen_center_position())
	var limit: float = reach * float(map.tile)
	if distance >= limit: return
	var stream := clip(id)
	if not stream: return
	var player := AudioStreamPlayer2D.new()
	player.stream = stream
	player.position = point
	player.max_distance = limit
	player.pitch_scale = pitch * randf_range(0.97, 1.03)
	player.volume_db = linear_to_db(level)
	add_child(player)
	active_effects += 1
	player.finished.connect(func():
		active_effects -= 1
		player.queue_free())
	player.play()

func _process(delta: float) -> void:
	if speech.playing and speech.get_playback_position() >= speech_end:
		speech.stop()
	if not camera or layers.is_empty(): return
	next_mix -= delta
	if next_mix <= 0.0:
		next_mix = 0.18
		update_mix()
	for id in layers:
		var player: AudioStreamPlayer2D = layers[id]
		var level := lerpf(db_to_linear(player.volume_db), levels[id], 1.0 - exp(-delta / 0.38))
		player.volume_db = linear_to_db(maxf(0.0001, level))

func update_mix() -> void:
	var center := camera.get_screen_center_position()
	var cell := Vector2(center.y + center.x * 0.5, center.y - center.x * 0.5) / float(map.tile)
	var total := 0.0
	var forest := 0.0
	var water := 0.0
	var river_side := Vector2.ZERO
	for y in range(maxi(0, floori(cell.y - 11)), mini(int(map.height), ceili(cell.y + 11))):
		for x in range(maxi(0, floori(cell.x - 11)), mini(int(map.width), ceili(cell.x + 11))):
			var offset := Vector2(x + 0.5, y + 0.5) - cell
			var weight := pow(maxf(0, 1 - offset.length_squared() / 121.0), 2)
			total += weight
			var terrain: int = map.terrain[y * int(map.width) + x]
			if terrain == 2: forest += weight
			elif terrain in [3, 5]:
				water += weight
				river_side += offset * weight
	var village := 0.0
	var village_side := Vector2.ZERO
	for house in map.buildings:
		if house.get("kind") in ["pillbox", "log_bunker"]: continue
		var offset := Vector2(house.x + house.w * 0.5, house.y + house.h * 0.5) - cell
		var weight := pow(maxf(0, 1 - offset.length_squared() / 144.0), 2)
		village += weight
		village_side += offset * weight
	var woods := clampf(2.4 * forest / maxf(1, total), 0, 1)
	var river := clampf(3.2 * water / maxf(1, total), 0, 1)
	var yards := clampf(village, 0, 1)
	set_layer("field", 1.0 - 0.76 * maxf(woods, maxf(river, yards)), center)
	set_layer("forest", woods, center)
	set_layer("river", river, center + Vector2(river_side.x - river_side.y, 0) * float(map.tile) / maxf(0.001, water))
	set_layer("village", yards, center + Vector2(village_side.x - village_side.y, 0) * float(map.tile) / maxf(0.001, village))

func set_layer(id: String, level: float, point: Vector2) -> void:
	if not layers.has(id): return
	layers[id].position = point
	levels[id] = level * AMBIENCE[id]
