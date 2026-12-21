extends "res://addons/mazat_structures/deformation_world.gd"
const ContactBody=preload("res://addons/mazat_structures/secondary_contact_body.gd")
const Director=preload("res://addons/mazat_structures/secondary_director.gd")
@export var secondary_enabled:=true
@export var structure_key:=""
@export var secondary_director:Node
var lineages:={}
var piece_epochs:={}
func configure_supported(path:String,profile:String,allow_raw:=false)->Error:
	if structure_key=="":structure_key="structure_"+str(get_instance_id())
	if not Support.valid_id(structure_key):return ERR_INVALID_PARAMETER
	var err:=super.configure_supported(path,profile,allow_raw)
	if err!=OK:return err
	for id in pieces:piece_epochs[id]=0
	if secondary_director==null:
		secondary_director=Director.new();secondary_director.name="SecondaryDirector";add_child(secondary_director)
	if not secondary_director.has_method("register_world") or not secondary_director.register_world(self,structure_key):return ERR_ALREADY_IN_USE
	return OK
func make_debris_body()->RigidBody3D:
	return ContactBody.new()
func primary_lineage(id:String)->Dictionary:
	return {"root":(structure_key+"/"+id).sha256_text().substr(0,24),"depth":0}
func valid_lineage(value:Variant)->bool:
	if not value is Dictionary or value.size()!=2 or not value.get("root") is String or value.root.length()!=24:return false
	for c in value.root:
		if not c in "0123456789abcdef":return false
	var n=value.get("depth")
	return (n is int or n is float) and is_finite(float(n)) and n==floor(n) and n>=0 and n<=8
func queue_event(event:Dictionary,repair:=false)->bool:
	if str(event.get("eventId","")).begins_with("secondary:") or event.has("_secondary"):return false
	return super.queue_event(event,repair)
func queue_secondary_hit(id:String,event_id:String,point:Vector3,normal:Vector3,impulse:Vector3,damage:float,root:String,depth:int)->bool:
	if not secondary_enabled or not event_id.begins_with("secondary:") or not event_id_valid(event_id) or not pieces.has(id) or health_map[id]<=0 or not point.is_finite() or not normal.is_finite() or normal.length_squared()<.001 or not impulse.is_finite() or not Support.positive(damage):return false
	var lineage:={"root":root,"depth":depth}
	if not valid_lineage(lineage) or depth<1 or depth>secondary_director.max_depth:return false
	return super.queue_event({"eventId":event_id,"point":point,"normal":normal.normalized(),"impulse":impulse,"operations":[{"id":id,"amount":damage}],"_secondary":lineage})
func plan_event(event:Dictionary,repair:=false)->Dictionary:
	var plan:=super.plan_event(event,repair)
	if not plan.ok or plan.get("duplicate",false):return plan
	var secondary:Variant=event.get("_secondary")
	if secondary!=null and (repair or not valid_lineage(secondary) or not str(plan.id).begins_with("secondary:")):return reject("invalid secondary provenance")
	var next:={}
	for id in plan.affected:
		if repair:continue
		var l:Dictionary=primary_lineage(plan.id)
		if secondary!=null:l=secondary.duplicate()
		elif plan.get("internal",false):
			if lineages.has(id):l=lineages[id].duplicate()
			else:
				# Support-triggered collapse inherits a known causal root from
				# the failed directly authored support; unrelated load events
				# start their own root.
				for edge in graph.nodes[id].supports:
					if lineages.has(edge.id) and health_map[edge.id]<=0:l=lineages[edge.id].duplicate();break
		next[id]=l
	plan.lineages=next
	return plan
func activate_change(c:Dictionary,plan:Dictionary)->void:
	piece_epochs[c.id]=int(piece_epochs.get(c.id,0))+1
	if c.state=="fractured" and plan.get("lineages",{}).has(c.id):lineages[c.id]=plan.lineages[c.id].duplicate()
	super.activate_change(c,plan)
func finalize(plan:Dictionary,result_metrics:Dictionary)->void:
	for id in plan.get("lineages",{}):
		lineages[id]=plan.lineages[id].duplicate()
	for id in plan.get("affected",{}):
		if plan.get("repair",false):
			piece_epochs[id]=int(piece_epochs[id])+1
			if plan.health[id]>=maximum[id]:lineages.erase(id)
	super.finalize(plan,result_metrics)
func limits()->Dictionary:
	var value:=super.limits()
	if is_instance_valid(secondary_director) and secondary_director.has_method("shared_quota"):value.physics=secondary_director.shared_quota(self,value.physics)
	return value
func can_activate_debris()->bool:
	return not is_instance_valid(secondary_director) or secondary_director.can_activate()
func on_debris_body_activated(body:RigidBody3D,row:Dictionary)->void:
	if not is_instance_valid(secondary_director):return
	secondary_director.body_activated(self,body)
	if not secondary_enabled:return
	var lineage:Dictionary=lineages.get(row.piece,primary_lineage("restored_"+row.piece))
	secondary_director.monitor(body,{"world":structure_key,"piece":row.piece,"token":str(piece_epochs.get(row.piece,0))+"/"+row.key,"root":lineage.root,"depth":int(lineage.depth),"material":field.kind_for(row.part)})
func on_debris_body_released(body:RigidBody3D)->void:
	if is_instance_valid(secondary_director):
		secondary_director.body_released(body);secondary_director.unmonitor(body)
	else:body.disarm()
func save_supported()->Dictionary:
	if is_instance_valid(secondary_director) and secondary_director.pending_for(structure_key):return {"ok":false,"reason":"wait for secondary impacts"}
	var data:=super.save_supported()
	if data.has("ok") and not data.ok:return data
	data.kind="structure-runtime-secondary";data.structureKey=structure_key;data.lineages=lineages.duplicate(true);data.pieceEpochs=piece_epochs.duplicate()
	return data
func restore_supported(data:Dictionary)->Error:
	if data.get("kind")!="structure-runtime-secondary" or data.get("structureKey")!=structure_key or not data.get("lineages") is Dictionary or not data.get("pieceEpochs") is Dictionary or data.pieceEpochs.size()!=pieces.size():return ERR_INVALID_DATA
	for id in data.lineages:
		if not pieces.has(id) or not valid_lineage(data.lineages[id]):return ERR_INVALID_DATA
	for id in pieces:
		var n=data.pieceEpochs.get(id)
		if not (n is int or n is float) or not is_finite(float(n)) or n<0 or n>9007199254740991 or n!=floor(n):return ERR_INVALID_DATA
	var base:=data.duplicate();base.kind="structure-runtime-deformation"
	var err:=super.restore_supported(base)
	if err==OK:lineages=data.lineages.duplicate(true);piece_epochs=data.pieceEpochs.duplicate()
	return err
func _exit_tree()->void:
	if is_instance_valid(secondary_director):
		secondary_director.unregister_world(self,structure_key)
		if field!=null:
			for r in field.records.values():
				if is_instance_valid(r.node) and r.node is RigidBody3D:secondary_director.unmonitor(r.node)
	super._exit_tree()
