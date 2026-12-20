shader_type spatial;
render_mode specular_disabled;
uniform vec4 base_color : source_color = vec4(0.7,0.7,0.7,1.0);
uniform vec3 shade_color : source_color = vec3(0.38,0.38,0.45);
uniform float threshold : hint_range(0.0,1.0) = 0.42;
uniform float softness : hint_range(0.001,0.2) = 0.025;
void fragment() {
	ALBEDO = base_color.rgb;
	ROUGHNESS = 0.9;
	METALLIC = 0.0;
}
void light() {
	float lambert = max(dot(NORMAL,LIGHT),0.0);
	float band = smoothstep(threshold-softness,threshold+softness,lambert);
	DIFFUSE_LIGHT += mix(shade_color,vec3(1.0),band) * LIGHT_COLOR * ATTENUATION * 0.318309886;
}
