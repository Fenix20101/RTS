shader_type canvas_item;
render_mode unshaded;

uniform sampler2D grass : source_color, repeat_enable, filter_linear;
uniform sampler2D grass_detail : source_color, repeat_enable, filter_linear_mipmap;
uniform sampler2D field : source_color, repeat_enable, filter_linear;
uniform sampler2D forest : source_color, repeat_enable, filter_linear_mipmap;
uniform sampler2D water : source_color, repeat_enable, filter_linear;
uniform sampler2D road : source_color, repeat_enable, filter_linear;
uniform sampler2D planks : source_color, repeat_enable, filter_linear;
uniform sampler2D rubble : source_color, repeat_enable, filter_linear;
uniform sampler2D sand : source_color, repeat_enable, filter_linear;
uniform sampler2D grass_worn : source_color, repeat_enable, filter_linear;
uniform sampler2D distances : repeat_disable, filter_linear;
uniform sampler2D biomes : repeat_disable, filter_linear;
uniform float tile;
uniform bool has_river = false;
uniform sampler2D river_axis : repeat_disable, filter_linear;

// Same channel normalization, contrast and crop patterns as R.paintTextured.
vec3 tint(vec3 sample_rgb, vec3 mean, vec3 target, float contrast) {
	return target * (1.0 + contrast * (sample_rgb * 255.0 / mean - 1.0)) / 255.0;
}

vec3 meadow(vec2 world) {
	vec3 broad = texture(grass, world / vec2(416.0, 320.0)).rgb;
	vec2 projected = vec2(world.x - world.y, (world.x + world.y) * 0.5);
	vec2 meadow_uv = abs(fract(projected / 320.0) * 2.0 - 1.0);
	vec3 blades = texture(grass_detail, meadow_uv).rgb;
	vec3 green = tint(blades, vec3(77,95,33), vec3(88,96,50), 0.57);
	float patches = dot(broad, vec3(0.25, 0.5, 0.25)) - 0.33;
	return green * (0.95 + clamp(patches * 1.15, -0.12, 0.12));
}

vec3 crop(vec2 world, int code, float light) {
	vec2 uv = (code % 2 == 1) ? world.yx : world;
	int variant = code / 2;
	vec3 soil = tint(texture(field, uv * (5.0 / 416.0)).rgb,
		vec3(68,54,45), vec3(138,124,84), 0.38);
	float spacing = variant == 4 ? 8.0 : 7.0;
	float row = (uv.x + (light - 0.5) * 1.6) / spacing;
	float shade = (dot(soil, vec3(0.25,0.5,0.25)) * 255.0 - 119.0) * 0.48
		+ cos(row * TAU) * 5.5;
	vec3 palette = variant == 1 ? vec3(100,79,58) :
		(variant == 3 ? vec3(137,124,86) : vec3(124,111,75));
	if (variant == 2 || variant == 4) {
		float stagger = mod(round(row), 2.0) * 3.5;
		vec2 delta = vec2((row - round(row)) * spacing, mod(uv.y + stagger, 7.0) - 3.5) / vec2(1.65,2.95);
		float growth = smoothstep(0.0, 1.0, 1.33 - dot(delta, delta)) * (0.66 + light * 0.28);
		palette = vec3(99,79,58) + growth * vec3(-27,24,-9);
	}
	return (palette + shade) / 255.0;
}

vec3 roadway(vec3 base, vec2 world, vec2 dist, float light, float jitter) {
	float d = dist.x * 2.0 + jitter;
	float edge = 1.0 - smoothstep(1.17, 1.79, d);
	vec3 worn = tint(texture(grass_worn, world / vec2(208,160)).rgb,
		vec3(100,98,53), vec3(105,105,67), 0.82);
	base = mix(base, worn, edge * 0.82 * (0.72 + light * 0.45));
	float rut = (1.0 - smoothstep(0.03, 0.23, dist.y + (light - 0.5) * 0.12))
		* (0.72 + 0.28 * smoothstep(0.24, 0.74, light));
	float dust = (1.0 - rut) * smoothstep(0.28, 0.71, light);
	vec3 dirt = tint(texture(road, world / 208.0).rgb,
		vec3(102,88,74), vec3(128,111,87), 0.68);
	dirt *= (0.8 + light * 0.42) * (1.0 - rut * 0.10 + dust * 0.13);
	return mix(base, dirt, 1.0 - smoothstep(0.70, 1.34, d));
}

vec3 surface(vec3 cell, vec2 world, float light) {
	int kind = int(round(cell.r * 255.0));
	if (has_river && (kind == 3 || kind == 8)) kind = 0;
	vec3 c;
	if (kind == 0) c = meadow(world);
	else if (kind == 1) c = crop(world, int(round(cell.b * 255.0)), light) * (0.8 + light * 0.42);
	else if (kind == 3) c = texture(water, world / 512.).rgb;
	else if (kind == 5) c = texture(planks, world / 128.).rgb;
	else if (kind == 6) {
		vec3 yard = tint(texture(grass_worn, world / vec2(208,160)).rgb,
			vec3(100,98,53), vec3(90,85,54), 0.58);
		vec3 soil = tint(texture(field, world / 64.0).rgb,
			vec3(68,54,45), vec3(88,73,53), 0.28);
		c = mix(soil, yard, smoothstep(0.1, 0.9, light));
	}
	else if (kind == 7) c = texture(rubble, world / 192.).rgb;
	else if (kind == 8) c = texture(sand, world / 256.).rgb;
	else c = meadow(world);
	return c * ((kind == 1 ? 1.0 : 1.13) + cell.g * 0.16);
}

// The river follows the exported continuous centreline in map coordinates.
vec3 river_surface(vec3 base, vec2 p, vec2 world, float center, float road_dist) {
	float bank_noise = sin(p.y * 1.21) * 0.10 + sin(p.y * 2.71 + p.x * 0.65) * 0.055;
	float d = abs(p.x - center) + bank_noise;
	float wet_band = 1.0 - smoothstep(2.35, 3.25, d);
	float shore = (1.0 - smoothstep(3.12, 3.57, d)) * smoothstep(0.52, 0.75, road_dist);
	vec3 bank = texture(sand, world / 256.0).rgb;
	bank = mix(bank, bank * vec3(0.69, 0.72, 0.74), wet_band * 0.75);
	base = mix(base, bank, shore);
	float water_edge = 1.0 - smoothstep(2.20, 2.39, d);
	vec3 fill = texture(water, world / 512.0).rgb;
	float shallow = smoothstep(1.70, 2.32, d);
	fill = mix(fill * vec3(0.89, 0.96, 1.04), mix(fill, bank, 0.18), shallow);
	return mix(base, fill, water_edge);
}

// Interpolate independent offsets in map space so edges stay fixed as the camera moves.
vec2 offset_at(vec2 cell) {
	vec3 v = fract(cell.xyx * vec3(0.1031, 0.1030, 0.0973));
	v += dot(v, v.yzx + 33.33);
	return fract((v.xx + v.yz) * v.zy) - 0.5;
}

vec2 contour(vec2 p) {
	vec2 i = floor(p);
	vec2 f = smoothstep(vec2(0.0), vec2(1.0), fract(p));
	return mix(mix(offset_at(i), offset_at(i + vec2(1,0)), f.x),
		mix(offset_at(i + vec2(0,1)), offset_at(i + vec2(1,1)), f.x), f.y);
}

vec2 coverage(vec2 uv, vec2 step_uv) {
	// Bilinear taps on both sides of the edge soften the outline over several cells.
	vec2 d = step_uv * 0.84;
	vec2 fringe = texture(biomes, uv + d).rg + texture(biomes, uv - d).rg
		+ texture(biomes, uv + vec2(d.x,-d.y)).rg + texture(biomes, uv - vec2(d.x,-d.y)).rg;
	return 0.18 * fringe + 0.28 * texture(biomes, uv).rg;
}

void fragment() {
	vec2 p = UV / TEXTURE_PIXEL_SIZE;
	vec2 world = p * tile;
	vec2 fine = texture(grass, world / 87.).rg - vec2(0.37);
	vec2 warp = contour(p / 3.8) * 0.93 + contour(p / 1.15) * 0.45
		+ contour(p * 2.8) * 0.18 + clamp(fine * 0.74, vec2(-0.15), vec2(0.15));
	int kind = int(round(texture(TEXTURE, UV).r * 255.0));
	vec2 q = p - 0.5 + warp;
	vec2 f = smoothstep(vec2(0.08), vec2(0.92), fract(q));
	vec2 a = (floor(q) + 0.5) * TEXTURE_PIXEL_SIZE;
	vec2 b = a + TEXTURE_PIXEL_SIZE;
	vec3 tl = texture(TEXTURE, a).rgb;
	vec3 tr = texture(TEXTURE, vec2(b.x,a.y)).rgb;
	vec3 bl = texture(TEXTURE, vec2(a.x,b.y)).rgb;
	vec3 br = texture(TEXTURE, b).rgb;
	float light = clamp(0.5 + (texture(grass, world / 840.0).g - 0.38) * 1.55, 0.0, 1.0);
	vec3 color = surface(tl, world, light);
	if (tl != tr || tl != bl || tl != br) {
		color = mix(mix(color, surface(tr, world, light), f.x),
			mix(surface(bl, world, light), surface(br, world, light), f.x), f.y);
	}
	vec2 mask = coverage((p + warp) * TEXTURE_PIXEL_SIZE, TEXTURE_PIXEL_SIZE);
	float cover = smoothstep(0.0, 0.98, mask.r);
	// Round off open fields without shrinking the small fenced garden plots.
	if (mask.g > 0.0 && mask.g < 0.90) {
		float rim = 1.0 - smoothstep(0.38, 0.87, mask.g + warp.y * 0.19);
		float field_weight = mix(mix(float(round(tl.r * 255.0) == 1.0), float(round(tr.r * 255.0) == 1.0), f.x),
			mix(float(round(bl.r * 255.0) == 1.0), float(round(br.r * 255.0) == 1.0), f.x), f.y);
		color = mix(color, meadow(world) * 1.13, rim * field_weight);
	}
	vec2 leaf_uv = world * (14.0 / 256.0);
	if (cover > 0.0) {
		vec3 leaves = texture(forest, leaf_uv).rgb;
		vec3 litter = texture(forest, mat2(vec2(0.8, 0.6), vec2(-0.6, 0.8)) * leaf_uv * 1.17).rgb;
		vec3 floor_color = tint(mix(leaves, litter, 0.4), vec3(66,58,26), vec3(76,72,49), 0.32)
			* (0.68 + light * 0.36 + mix(mix(tl.g, tr.g, f.x), mix(bl.g, br.g, f.x), f.y) * 0.16);
		color = mix(color, floor_color, cover);
	}
	vec2 dist = texture(distances, UV).rg;
	if (kind == 5) color = texture(planks, world / 128.).rgb * 1.13;
	if (dist.x < 0.96 && kind != 5 && kind != 6) {
		color = roadway(color, world, dist, light, clamp(warp.x * 0.32, -0.15, 0.15));
	}
	if (has_river && kind != 5) {
		vec2 encoded = texture(river_axis, vec2(0.5, UV.y)).rg;
		float center = encoded.r * 255.0 + encoded.g;
		color = river_surface(color, p, world, center + warp.y * 0.38, dist.x);
	}
	COLOR = vec4(color, 1.);
}
