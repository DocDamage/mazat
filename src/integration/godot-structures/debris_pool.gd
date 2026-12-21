extends RefCounted
var unused_bodies:Array[RigidBody3D]=[]
var unused_visuals:Array[MeshInstance3D]=[]
var capacity:=128
var body_factory:Callable
var body_created:=0
var body_reused:=0
var visual_created:=0
var visual_reused:=0
func create_body()->RigidBody3D:
	var body:RigidBody3D=body_factory.call() if body_factory.is_valid() else RigidBody3D.new()
	body.freeze=true;body.collision_layer=0;body.collision_mask=0
	body.add_child(MeshInstance3D.new())
	body.add_child(CollisionShape3D.new())
	body_created+=1
	return body
func prewarm(bodies:int,visuals:int)->void:
	for i in mini(bodies,capacity):unused_bodies.append(create_body())
	for i in mini(visuals,capacity):
		unused_visuals.append(MeshInstance3D.new());visual_created+=1
func acquire_body()->RigidBody3D:
	if unused_bodies.is_empty():return create_body()
	body_reused+=1
	return unused_bodies.pop_back()
func release_body(body:RigidBody3D)->void:
	body.freeze=true;body.collision_layer=0;body.collision_mask=0
	body.linear_velocity=Vector3.ZERO;body.angular_velocity=Vector3.ZERO
	body.sleeping=true;body.continuous_cd=false
	body.get_child(0).mesh=null;body.get_child(0).material_override=null
	body.get_child(1).shape=null
	for key in body.get_meta_list():body.remove_meta(key)
	if body.get_parent()!=null:body.get_parent().remove_child(body)
	body.transform=Transform3D.IDENTITY;body.physics_material_override=null
	if unused_bodies.size()<capacity:unused_bodies.append(body)
	else:body.free()
func acquire_visual()->MeshInstance3D:
	if unused_visuals.is_empty():visual_created+=1;return MeshInstance3D.new()
	visual_reused+=1
	return unused_visuals.pop_back()
func release_visual(node:MeshInstance3D)->void:
	if node.get_parent()!=null:node.get_parent().remove_child(node)
	node.mesh=null;node.material_override=null;node.transform=Transform3D.IDENTITY
	if unused_visuals.size()<capacity:unused_visuals.append(node)
	else:node.free()
func close()->void:
	for b in unused_bodies:b.free()
	for v in unused_visuals:v.free()
	unused_bodies.clear();unused_visuals.clear()
