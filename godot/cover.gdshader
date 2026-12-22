shader_type canvas_item;
render_mode unshaded;
uniform bool shadow;
uniform bool silhouette;
uniform bool meadow = false;
uniform float meadow_opacity = 1.0;
uniform sampler2D unit_clearance : repeat_disable, filter_linear;
uniform vec2 map_world_size = vec2(1.0);
varying vec2 world_point;
varying flat vec4 rect;
varying vec4 tint;

void vertex() {
	rect = INSTANCE_CUSTOM;
	tint = COLOR;
	if (meadow) {
		float phase = TIME * 1.65 + dot(MODEL_MATRIX[3].xy, vec2(0.028, 0.039));
		VERTEX.x += sin(phase) * 0.036 * pow(clamp(0.5 - VERTEX.y, 0.0, 1.0), 2.0);
		vec2 projected = (MODEL_MATRIX * vec4(VERTEX, 0.0, 1.0)).xy;
		world_point = vec2(projected.y + projected.x * 0.5, projected.y - projected.x * 0.5);
	}
}

void fragment() {
	if (shadow && !silhouette) {
		COLOR = tint;
		COLOR.a *= 1.0 - smoothstep(0.22, 0.50, length(UV - 0.5));
	} else {
		// QuadMesh uses the opposite vertical UV axis from CanvasItem.
		vec2 uv = vec2(UV.x, 1.0 - UV.y);
		vec2 pixel = rect.xy + 1.5 + uv * (rect.zw - 3.0);
		float lod = clamp(log2(max(length(dFdx(pixel)), length(dFdy(pixel)))), 0.0, meadow ? 4.5 : 2.0);
		vec4 art = textureLod(TEXTURE, pixel * TEXTURE_PIXEL_SIZE, silhouette ? max(lod, 1.15) : lod);
		COLOR = silhouette ? vec4(tint.rgb, art.a * tint.a) : art * tint;
		if (meadow) {
			float clearance = texture(unit_clearance, world_point / map_world_size).r;
			COLOR.a *= meadow_opacity * (1.0 - clearance);
		}
	}
}
