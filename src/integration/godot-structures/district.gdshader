shader_type spatial;
uniform sampler2D pigment : source_color, repeat_enable, filter_linear_mipmap_anisotropic;
uniform vec4 tint : source_color;
uniform float rough = 0.8;
uniform float metal = 0.0;
varying vec2 projected;
void vertex(){
 vec3 p=(MODEL_MATRIX*vec4(VERTEX,1.0)).xyz;
 vec3 n=abs(mat3(MODEL_MATRIX)*NORMAL);
 projected=0.5*((n.y>=n.x&&n.y>=n.z)?p.xz:((n.x>n.z)?p.zy:p.xy));
}
void fragment(){
 ALBEDO=tint.rgb*texture(pigment,projected).rgb;
 ROUGHNESS=rough;
 METALLIC=metal;
}
