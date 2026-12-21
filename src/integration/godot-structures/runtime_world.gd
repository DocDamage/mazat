extends "res://addons/mazat_structures/advanced_world.gd"
const Fracture=preload("res://addons/mazat_structures/runtime_fracture.gd")
const Cutter=preload("res://addons/mazat_structures/runtime_cut.gd")
@export_range(2,16) var shards_per_mesh:=5
@export var max_triangles_per_piece:=6000
@export var max_triangles_per_event:=12000
@export var max_runtime_triangles:=100000
@export var max_fractures_per_event:=6
var runtime_models:={}
var recipes:={}
var staged:={}
var request:={}
var replay:={}
var last_metrics:={}
func configure_supported(path:String,profile:String,allow_raw:=false)->Error:
	var raw=JSON.parse_string(FileAccess.get_file_as_string(path))
	if not raw is Dictionary or not raw.get("pieces") is Array:return ERR_INVALID_DATA
	for record in raw.pieces:
		if not record is Dictionary or record.get("state")=="fractured":return ERR_INVALID_DATA
	var r:=super.configure_supported(path,profile,allow_raw)
	if r!=OK:return r
	for id in pieces:
		var p:Node3D=pieces[id]
		p.states=p.states.duplicate(true)
		if p.state=="fractured":return ERR_INVALID_DATA
		for state_name in ["intact","damaged"]:
			var spec:Dictionary=p.states[state_name]
			if spec.get("surfaceCollision",false) and spec.colliders.is_empty():
				var model:=load_model(spec)
				for entry in meshes(model):
					var box:AABB=entry.transform*entry.mesh.get_aabb()
					spec.colliders.append({"id":"bounds_"+str(spec.colliders.size()),"center":array3(box.get_center()),"size":array3(box.size)})
				model.free()
	return OK

func meshes(model:Node3D)->Array:
	var result:=[]
	for node in model.find_children("*","MeshInstance3D",true,false):
		if node.name.begins_with("detail_"):continue
		var transform:=Transform3D.IDENTITY
		var at:Node3D=node
		while at!=model:
			transform=at.transform*transform;at=at.get_parent()
		result.append({"mesh":node.mesh,"transform":transform,"name":str(node.name)})
	return result

func load_model(spec:Dictionary)->Node3D:
	if not spec.has("runtime"):return super.load_model(spec)
	if not runtime_models.has(spec.runtime):return null
	var node:=Node3D.new()
	for part in runtime_models[spec.runtime]:
		var visual:=MeshInstance3D.new()
		visual.name=part.id;visual.mesh=part.mesh
		node.add_child(visual)
	return node

func material_kind(mesh:Mesh)->String:
	for i in mesh.get_surface_count():
		var m:=mesh.surface_get_material(i)
		if m!=null:
			var name:=m.resource_name.to_lower()
			if "glass" in name:return "glass"
			if "wood" in name or "timber" in name:return "wood"
	return "stone"

func prepare_piece(p:Node3D,recipe:Dictionary)->Dictionary:
	var source:Dictionary=p.states[recipe.source]
	var model:=super.load_model(source)
	if model==null:return {}
	var entries:=meshes(model)
	model.free()
	if entries.is_empty() or entries.size()>64:return {}
	var total:=0;var parts:=[];var broken:=false
	for entry in entries:
		var mesh:Mesh=entry.mesh;var transform:Transform3D=entry.transform
		var hit:Vector3=vec(recipe.point);var normal:Vector3=vec(recipe.normal)
		var material:String=source.get("solverMaterial",material_kind(mesh))
		if not material in ["stone","concrete","wood","steel","glass"]:return {}
		var distance:=hit.distance_to((transform*mesh.get_aabb()).get_center())
		var target:int=shards_per_mesh if distance<2.0 else 2
		var incoming:=0
		for surface in mesh.get_surface_count():
			var arrays:=mesh.surface_get_arrays(surface)
			var indices=arrays[Mesh.ARRAY_INDEX]
			incoming+=int((indices.size() if indices!=null and indices.size()>0 else arrays[Mesh.ARRAY_VERTEX].size())/3)
		if incoming>max_triangles_per_piece-total:return {}
		if incoming>500:target=mini(target,3)
		var result:=Fracture.generate(mesh,transform,hit,normal,int(recipe.seed)+parts.size(),target,max_triangles_per_piece-total,material)
		if result.is_empty():
			# Preserve a whole closed member where a cut cannot fit the budget.
			var d:=Cutter.data(mesh,transform)
			if d.is_empty() or not Cutter.manifold(d.faces) or absf(Cutter.volume(d.faces))<.000001:return {}
			var b:=Fracture.bounds(d.faces)
			var center:=b.get_center();var visual:=Fracture.mesh_from(d.faces,d.materials,center)
			var hull:=visual.create_convex_shape(true,true)
			if hull==null:return {}
			result={"triangles":d.faces.size(),"parts":[{"mesh":visual,"hull":hull,"center":center,"size":b.size,"volume":absf(Cutter.volume(d.faces))}]}
		else:broken=true
		total+=result.triangles
		if total>max_triangles_per_piece:return {}
		for part in result.parts:
			part.id="rt_%03d"%parts.size();part.material=material;parts.append(part)
		if parts.size()>64:return {}
	if not broken:return {}
	var runtime_key:String="runtime/"+p.record.pieceId
	var chunks:=[]
	for part in parts:
		chunks.append({"id":part.id,"center":array3(part.center),"size":array3(part.size),"volume":part.volume,"material":part.material,"hull":true})
	return {"parts":parts,"triangles":total,"spec":{"sha256":runtime_key,"runtime":runtime_key,"chunks":chunks,"colliders":[]},"recipe":recipe}

func install_stage(id:String,data:Dictionary)->void:
	var p:Node3D=pieces[id]
	p.states.fractured=data.spec
	runtime_models[data.spec.runtime]=data.parts
	for part in data.parts:hulls[data.spec.runtime+"/"+part.id]=part.hull
	staged[id]=data
func clear_stage(id:String)->void:
	var p:Node3D=pieces[id]
	var k:String="runtime/"+id
	runtime_models.erase(k)
	for key in hulls.keys():
		if key.begins_with(k+"/"):hulls.erase(key)
	p.states.fractured=manifest.assets[p.record.piece].states.fractured.duplicate(true)
	staged.erase(id)
	recipes.erase(id)

func apply_event(event:Dictionary,repair:=false)->Dictionary:
	request=event
	var start:=Time.get_ticks_usec()
	var result:=super.apply_event(event,repair)
	request={}
	if not result.ok:
		for id in staged.keys():clear_stage(id)
	else:
		last_metrics.elapsed_ms=(Time.get_ticks_usec()-start)/1000.0
		result["runtime_metrics"]=last_metrics.duplicate()
	return result

func preflight(changes:Array)->String:
	var count:=0;var budget:=0
	if request.get("normal")!=null and (not request.normal is Vector3 or not request.normal.is_finite()):return "invalid impact normal"
	for change in changes:
		if change.state!="fractured" or staged.has(change.id):continue
		count+=1
		if count>max_fractures_per_event:return "runtime fracture event limit"
		var p:Node3D=pieces[change.id]
		var hit:Vector3=p.to_local(request.get("point",p.global_position))
		var direction:Vector3=p.global_transform.basis.inverse()*request.get("normal",request.get("impulse",Vector3.BACK))
		if direction.length_squared()<.001:direction=Vector3.BACK
		var recipe:Dictionary=replay.get(change.id,{"source":p.state,"point":array3(hit),"normal":array3(direction.normalized()),"seed":hash(str(request.get("eventId",""))+change.id)})
		var data:=prepare_piece(p,recipe)
		if data.is_empty():return "runtime fracture refused: mesh topology or budget"
		budget+=data.triangles
		if budget>max_triangles_per_event:return "runtime fracture triangle event limit"
		install_stage(change.id,data)
	var live:=0
	for id in runtime_models:
		for part in runtime_models[id]:
			for s in part.mesh.get_surface_count():
				live+=part.mesh.surface_get_array_index_len(s)/3
	if live>max_runtime_triangles:return "runtime live triangle budget"
	last_metrics={"new_triangles":budget,"live_triangles":live,"modules":count}
	return super.preflight(changes)

func commit_changes(next:Dictionary,changes:Array,point:Vector3,impulse:Vector3,direct:Dictionary={})->void:
	super.commit_changes(next,changes,point,impulse,direct)
	for c in changes:
		if c.state=="fractured" and staged.has(c.id):
			recipes[c.id]=staged[c.id].recipe;staged.erase(c.id)
		elif c.from=="fractured":clear_stage(c.id)

func save_supported()->Dictionary:
	var data:=super.save_supported()
	data["runtime_recipes"]=recipes.duplicate(true)
	data["fracture_revision"]=1
	data["fracture_settings"]=[shards_per_mesh,max_triangles_per_piece]
	return data

# Restore into a freshly configured world or restore transforms for identical cuts.
func restore_supported(data:Dictionary)->Error:
	var settings=data.get("fracture_settings")
	if data.get("fracture_revision")!=1 or not valid_vector(settings,2) or settings[0]!=shards_per_mesh or settings[1]!=max_triangles_per_piece or not data.get("runtime_recipes") is Dictionary:return ERR_INVALID_DATA
	if not data.get("debris") is Dictionary or data.runtime_recipes.size()!=data.debris.size() or data.runtime_recipes.size()>max_live_chunks:return ERR_INVALID_DATA
	for id in recipes:
		if data.runtime_recipes.get(id)!=recipes[id]:return ERR_BUSY
	for id in data.runtime_recipes:
		var r=data.runtime_recipes[id]
		if not pieces.has(id) or not data.debris.has(id) or not r is Dictionary or not r.get("source") in ["intact","damaged"] or not valid_vector(r.get("point"),3) or not valid_vector(r.get("normal"),3) or not (r.get("seed") is int or r.get("seed") is float):
			for key in staged.keys():clear_stage(key)
			return ERR_INVALID_DATA
		if recipes.has(id):continue
		if not is_finite(float(r.seed)) or absf(r.seed)>4294967295 or vec(r.normal).length()<.9 or vec(r.point).length()>10000:
			for key in staged.keys():clear_stage(key)
			return ERR_INVALID_DATA
		var plan:=prepare_piece(pieces[id],r)
		if plan.is_empty():
			for key in staged.keys():clear_stage(key)
			return ERR_INVALID_DATA
		install_stage(id,plan)
	var err:=super.restore_supported(data)
	if err!=OK:
		for id in staged.keys():clear_stage(id)
	return err

# For direct ray/projectile contacts use the exact collider ID, hit point and surface normal.
func queue_surface_hit(id:String,event_id:String,point:Vector3,normal:Vector3,impulse:Vector3,damage_amount:float)->bool:
	if not pieces.has(id) or not event_id_valid(event_id) or not point.is_finite() or not normal.is_finite() or normal.length_squared()<.0001 or not impulse.is_finite() or not Support.positive(damage_amount):return false
	if pieces[id].state=="fractured":return false
	return queue_event({"eventId":event_id,"point":point,"normal":normal.normalized(),"impulse":impulse,"operations":[{"id":id,"amount":damage_amount}]})
