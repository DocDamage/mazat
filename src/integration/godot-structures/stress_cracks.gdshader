shader_type spatial;
render_mode blend_mix, depth_draw_never, cull_back, unshaded, shadows_disabled;
uniform vec3 crack_origin;
uniform float severity : hint_range(0.0,1.0) = 0.2;
uniform int mode = 0;
varying vec3 world_position;
varying vec3 world_normal;
void vertex(){
	world_position=(MODEL_MATRIX*vec4(VERTEX,1.0)).xyz;
	world_normal=normalize(MODEL_NORMAL_MATRIX*NORMAL);
}
vec2 hash2(vec2 p){
	return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453);
}
float cracks(vec2 p){
	vec2 base=floor(p);
	float a=10.0,b=10.0;
	for(int x=-1;x<=1;x++){
		for(int y=-1;y<=1;y++){
			vec2 cell=base+vec2(float(x),float(y));
			float d=length(cell+0.15+0.7*hash2(cell)-p);
			if(d<a){b=a;a=d;}else{b=min(b,d);}
		}
	}
	return b-a;
}
void fragment(){
	vec3 delta=world_position-crack_origin;
	vec3 n=abs(world_normal);
	vec2 uv=n.x>n.y&&n.x>n.z?world_position.zy:(n.y>n.z?world_position.xz:world_position.xy);
	float scale=mode==2?8.0:3.0;
	vec2 coord=uv*scale;
	if(mode==1){coord*=vec2(4.0,0.35);}
	float extent=0.18+severity*5.0;
	if(length(delta)>extent){discard;}
	float edge=cracks(coord);
	float mask=1.0-smoothstep(extent*0.75,extent,length(delta));
	float width=0.012+severity*0.06;
	float line=(1.0-smoothstep(width,width+0.025,edge))*mask;
	if(mode==3){line*=0.45;}
	if(line<0.02){discard;}
	ALBEDO=mode==2?vec3(0.77,0.89,0.91):vec3(0.065,0.045,0.035);
	ALPHA=clamp(line*(0.4+severity),0.0,0.94);
}
