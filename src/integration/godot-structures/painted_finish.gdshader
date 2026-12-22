shader_type spatial;
render_mode specular_disabled;
uniform sampler2D brush : source_color, filter_linear_mipmap_anisotropic, repeat_disable;
void fragment() {
    ALBEDO = texture(brush,UV).rgb * COLOR.rgb;
    METALLIC = 0.0;
    ROUGHNESS = 0.87;
}
void light() {
    float lambert = max(dot(NORMAL,LIGHT),0.0);
    float mid = smoothstep(0.22,0.28,lambert);
    float sun = smoothstep(0.67,0.74,lambert);
    vec3 bands = mix(vec3(0.21,0.26,0.41),vec3(0.68,0.70,0.75),mid);
    bands = mix(bands,vec3(1.0,0.95,0.86),sun);
    DIFFUSE_LIGHT += bands * LIGHT_COLOR * ATTENUATION / PI;
}
