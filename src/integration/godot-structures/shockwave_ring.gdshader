shader_type spatial;
render_mode unshaded, cull_disabled, depth_draw_never, blend_add;
uniform float opacity : hint_range(0.0,1.0) = 1.0;
void fragment(){
 vec2 uv=UV*2.0-1.0;
 float r=length(uv);
 float band=smoothstep(.72,.84,r)*(1.0-smoothstep(.94,1.0,r));
 float ripple=.4+.6*smoothstep(.75,.91,r);
 ALBEDO=vec3(.62,.84,1.0);
 ALPHA=band*ripple*opacity*.7;
}
