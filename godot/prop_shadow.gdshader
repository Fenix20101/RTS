shader_type canvas_item;
render_mode unshaded;

void fragment() {
	COLOR = vec4(0.075, 0.09, 0.045, COLOR.a * 0.35);
}
