shader_type canvas_item;
render_mode unshaded;
uniform bool shadow;
uniform bool silhouette;
varying flat vec4 rect;
varying vec4 tint;

void vertex() {
	rect = INSTANCE_CUSTOM;
	tint = COLOR;
}

void fragment() {
	if (shadow && !silhouette) {
		COLOR = tint;
		COLOR.a *= 1.0 - smoothstep(0.22, 0.50, length(UV - 0.5));
	} else {
		// QuadMesh uses the opposite vertical UV axis from CanvasItem.
		vec2 uv = vec2(UV.x, 1.0 - UV.y);
		vec2 pixel = rect.xy + 1.5 + uv * (rect.zw - 3.0);
		float lod = clamp(log2(max(length(dFdx(pixel)), length(dFdy(pixel)))), 0.0, 2.0);
		vec4 art = textureLod(TEXTURE, pixel * TEXTURE_PIXEL_SIZE, silhouette ? max(lod, 1.15) : lod);
		COLOR = silhouette ? vec4(tint.rgb, art.a * tint.a) : art * tint;
	}
}
