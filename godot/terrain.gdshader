shader_type canvas_item;
render_mode unshaded;

uniform sampler2D grass : source_color, repeat_enable, filter_linear;
uniform sampler2D field : source_color, repeat_enable, filter_linear;
uniform sampler2D forest : source_color, repeat_enable, filter_linear;
uniform sampler2D water : source_color, repeat_enable, filter_linear;
uniform sampler2D road : source_color, repeat_enable, filter_linear;
uniform sampler2D planks : source_color, repeat_enable, filter_linear;
uniform sampler2D rubble : source_color, repeat_enable, filter_linear;
uniform sampler2D sand : source_color, repeat_enable, filter_linear;
uniform sampler2D grass_worn : source_color, repeat_enable, filter_linear;
uniform sampler2D distances : repeat_disable, filter_linear;
uniform float tile;

// Same channel normalization, contrast and crop patterns as R.paintTextured.
vec3 tint(vec3 sample_rgb, vec3 mean, vec3 target, float contrast) {
	return target * (1.0 + contrast * (sample_rgb * 255.0 / mean - 1.0)) / 255.0;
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
	vec3 c;
	if (kind == 0) c = texture(grass, world / vec2(416.,320.)).rgb;
	else if (kind == 1) c = crop(world, int(round(cell.b * 255.0)), light) * (0.8 + light * 0.42);
	else if (kind == 2) c = tint(texture(forest, world * (7.0 / 256.0)).rgb,
		vec3(66,58,26), vec3(76,72,49), 0.32) * (0.68 + light * 0.36);
	else if (kind == 3) c = texture(water, world / 512.).rgb;
	else if (kind == 5) c = texture(planks, world / 128.).rgb;
	else if (kind == 8) c = texture(sand, world / 256.).rgb;
	else c = texture(rubble, world / 192.).rgb;
	return c * ((kind == 1 || kind == 2 ? 1.0 : 1.13) + cell.g * 0.16);
}

void fragment() {
	vec2 p = UV / TEXTURE_PIXEL_SIZE;
	vec2 world = p * tile;
	// Perturb the transition inside a narrow strip along each tile boundary.
	vec2 noise = texture(grass, world / 87.).rg - vec2(0.37);
	vec2 q = p - 0.5 + clamp(noise * 0.55, vec2(-0.12), vec2(0.12));
	vec2 f = smoothstep(vec2(0.26), vec2(0.74), fract(q));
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
	vec2 dist = texture(distances, UV).rg;
	int kind = int(round(texture(TEXTURE, UV).r * 255.0));
	if (dist.x < 0.96 && kind != 5 && kind != 6) {
		color = roadway(color, world, dist, light, clamp(noise.x * 0.65, -0.10, 0.10));
	}
	COLOR = vec4(color, 1.);
}
