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
uniform float tile;

vec3 surface(vec2 cell, vec2 world) {
	int kind = int(round(cell.r * 255.0));
	vec3 c;
	if (kind == 0) c = texture(grass, world / vec2(416.,320.)).rgb;
	else if (kind == 1) c = texture(field, world / 416.).rgb;
	else if (kind == 2) c = texture(forest, world / 256.).rgb;
	else if (kind == 3) c = texture(water, world / 512.).rgb;
	else if (kind == 4) c = texture(road, world / 416.).rgb;
	else if (kind == 5) c = texture(planks, world / 128.).rgb;
	else if (kind == 8) c = texture(sand, world / 256.).rgb;
	else c = texture(rubble, world / 192.).rgb;
	return c * (1.13 + cell.g * 0.16);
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
	vec2 tl = texture(TEXTURE, a).rg;
	vec2 tr = texture(TEXTURE, vec2(b.x,a.y)).rg;
	vec2 bl = texture(TEXTURE, vec2(a.x,b.y)).rg;
	vec2 br = texture(TEXTURE, b).rg;
	vec3 color = surface(tl, world);
	if (tl != tr || tl != bl || tl != br) {
		color = mix(mix(color, surface(tr, world), f.x),
			mix(surface(bl, world), surface(br, world), f.x), f.y);
	}
	COLOR = vec4(color, 1.);
}
