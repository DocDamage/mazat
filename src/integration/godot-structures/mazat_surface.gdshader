shader_type spatial;
// Painted surface: a picture times the module's colour, with relief. Broken
// pieces carry no tangents, so the frame comes from the picture's own layout.
render_mode cull_back, diffuse_burley, specular_schlick_ggx;
uniform vec3 base_color = vec3(1.0);
uniform sampler2D albedo_picture : source_color, repeat_enable, filter_linear_mipmap_anisotropic;
uniform sampler2D relief_picture : repeat_enable, filter_linear_mipmap_anisotropic;
uniform float surface_roughness = 0.9;
uniform float relief : hint_range(0.0, 2.0) = 1.0;
uniform vec3 glow = vec3(0.0);
void fragment() {
	vec3 paint = texture(albedo_picture, UV).rgb;
	ALBEDO = paint * base_color;
	ROUGHNESS = surface_roughness;
	SPECULAR = 0.3;
	EMISSION = glow * paint;
	vec3 across = dFdx(VERTEX), down = dFdy(VERTEX);
	vec2 uv_across = dFdx(UV), uv_down = dFdy(UV);
	vec3 a = cross(down, NORMAL), b = cross(NORMAL, across);
	float facing = sign(dot(across, a));
	vec3 u = (a * uv_across.x + b * uv_down.x) * facing;
	vec3 v = (a * uv_across.y + b * uv_down.y) * facing;
	float size = max(dot(u, u), dot(v, v));
	if (size > 0.0) {
		float k = inversesqrt(size);
		vec3 n = texture(relief_picture, UV).rgb * 2.0 - 1.0;
		// Pictures rise towards their top edge, which is towards lower v.
		NORMAL = normalize(u * k * n.x * relief - v * k * n.y * relief + NORMAL * n.z);
	}
}
