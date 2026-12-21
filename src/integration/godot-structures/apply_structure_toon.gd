extends RefCounted
const Toon = preload("res://addons/mazat_structures/mazat_toon.gdshader")
## Explicit call on a structure-only Node3D subtree. Preserve alpha and all
## textured/normal-mapped materials; no destructive source resource mutation.
static func apply(root: Node3D, shade: Color, threshold: float, softness: float) -> int:
	var count := 0
	for node in root.find_children("*","MeshInstance3D",true,false):
		var mesh := node as MeshInstance3D
		if mesh.mesh == null: continue
		for i in range(mesh.mesh.get_surface_count()):
			var previous := mesh.get_active_material(i) as StandardMaterial3D
			if previous == null or previous.transparency != BaseMaterial3D.TRANSPARENCY_DISABLED or previous.albedo_texture != null or previous.normal_enabled or previous.metallic_texture != null or previous.roughness_texture != null: continue
			var material := ShaderMaterial.new()
			material.shader=Toon
			material.set_shader_parameter("base_color",previous.albedo_color)
			material.set_shader_parameter("shade_color",Vector3(shade.r,shade.g,shade.b))
			material.set_shader_parameter("threshold",clampf(threshold,0.0,1.0))
			material.set_shader_parameter("softness",clampf(softness,.001,.2))
			mesh.set_surface_override_material(i,material)
			count+=1
	return count
