extends RefCounted
const Model=preload("res://addons/mazat_structures/stress_model.gd")
const ShaderCode=preload("res://addons/mazat_structures/stress_cracks.gdshader")
var assigned:={}
var overlays:={}
func clear(id:String)->void:
	for item in assigned.get(id,[]):
		if is_instance_valid(item.mesh) and item.mesh.material_overlay==item.material:
			item.mesh.material_overlay=item.previous
	assigned.erase(id);overlays.erase(id)
func update(world:Node3D,point:Vector3,cap:int)->void:
	var candidates:=[]
	for id in world.pieces:
		var p:Node3D=world.pieces[id]
		var severity:float=1.0-float(world.health_map[id])/p.max_health
		if p.state=="fractured" or severity<.035:continue
		var d:=point.distance_squared_to(p.global_position)
		if d<900:candidates.append({"id":id,"distance":d,"severity":severity})
	candidates.sort_custom(func(a,b):return a.distance<b.distance if a.distance!=b.distance else a.id<b.id)
	var keep:={}
	for i in mini(cap,candidates.size()):
		var c:Dictionary=candidates[i];var id:String=c.id;var p:Node3D=world.pieces[id]
		keep[id]=true
		# When intact changes to damaged, old mesh instances become invalid.
		var stale:bool=not assigned.has(id) or assigned[id].is_empty()
		if not stale:
			for item in assigned[id]:
				if not is_instance_valid(item.mesh) or not p.active.is_ancestor_of(item.mesh):stale=true;break
		if stale:
			clear(id)
			var mat:=ShaderMaterial.new();mat.shader=ShaderCode
			overlays[id]=mat;assigned[id]=[]
			for mesh in p.active.find_children("*","MeshInstance3D",true,false):
				if mesh.material_overlay!=null or not mesh.is_visible_in_tree():continue
				assigned[id].append({"mesh":mesh,"material":mat,"previous":mesh.material_overlay})
				mesh.material_overlay=mat
				if assigned[id].size()>=2:break
		if overlays.has(id):
			var mat:ShaderMaterial=overlays[id]
			mat.set_shader_parameter("severity",c.severity)
			mat.set_shader_parameter("crack_origin",p.to_global(world.crack_points.get(id,Vector3.ZERO)))
			mat.set_shader_parameter("mode",Model.MATERIALS[world.kinds[id]].mode)
	for id in assigned.keys():
		if not keep.has(id):clear(id)
