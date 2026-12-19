shader_type canvas_item;
render_mode unshaded;
uniform bool shadow;
varying flat vec4 rect;
varying vec4 tint;

void vertex() {
	rect = INSTANCE_CUSTOM;
	tint = COLOR;
}

void fragment() {
	if (shadow) {
		COLOR = tint;
		COLOR.a *= 1.0 - smoothstep(0.22, 0.50, length(UV - 0.5));
	} else {
		// QuadMesh uses the opposite vertical UV axis from CanvasItem.
		vec2 uv = vec2(UV.x, 1.0 - UV.y);
		vec2 pixel = rect.xy + 1.5 + uv * (rect.zw - 3.0);
		float lod = clamp(log2(max(length(dFdx(pixel)), length(dFdy(pixel)))), 0.0, 2.0);
		COLOR = textureLod(TEXTURE, pixel * TEXTURE_PIXEL_SIZE, lod) * tint;
	}
}
